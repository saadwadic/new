import axios from 'axios';

class ShopifyStoreCreditService {
  constructor() {
    this.shopifyStoreUrl = process.env.SHOPIFY_STORE_URL;
    this.apiVersion = process.env.SHOPIFY_API_VERSION || '2024-01';
    this.accessToken = process.env.SHOPIFY_ACCESS_TOKEN;
    
    this.shopifyAPI = axios.create({
      baseURL: `https://${this.shopifyStoreUrl}/admin/api/${this.apiVersion}`,
      headers: {
        'X-Shopify-Access-Token': this.accessToken,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    });
  }

  /**
   * Create REAL store credit using Store Credit Transactions API
   */
  async createStoreCredit({ customerId, amount, currency = 'USD', note = '' }) {
    try {
      // Validate inputs
      if (!customerId) {
        throw new Error('Customer ID is required');
      }
  
      if (!amount || amount <= 0) {
        throw new Error('Valid amount is required');
      }
  
      // Get customer first to verify existence
      const customer = await this.getCustomer(customerId);
      if (!customer) {
        throw new Error(`Customer not found: ${customerId}`);
      }
  
      let result;
      
      // Try the storeCreditAccountCredit mutation first
      // try {
        result = await this.createStoreCreditWithStoreCreditAPI(customerId, amount, currency, note);
      // } catch (firstError) {
      //   console.log('First method failed, trying alternative:', firstError.message);
        
      //   // Fallback to your current method
      //   result = await this.createStoreCreditTransaction(customerId, amount, currency, note);
      // }
  
      return {
        success: true,
        ...result,
        amount: amount,
        currency: currency,
        message: `$${amount} store credit added successfully to your account!`,
        customer: {
          id: customer.id,
          email: customer.email,
          name: `${customer.first_name} ${customer.last_name}`.trim()
        }
      };
  
    } catch (error) {
      console.error('Create store credit error:', error);
      return {
        success: false,
        error: error.message,
        message: `Failed to create store credit: ${error.message}`
      };
    }
  }

  /**
   * Create store credit using Store Credit Transactions API
   */
  async createStoreCreditTransaction(customerId, amount, currency, note) {
    try {
      const isPlusStore = process.env.SHOPIFY_IS_PLUS === 'true';
  
        // 🏆 Shopify Plus: Use Store Credit GraphQL mutation
        console.log('🏦 Using Shopify Plus Store Credit API');
  
        const query = `
          mutation createStoreCredit($customerId: ID!, $amount: MoneyInput!, $note: String!) {
            customerCreditAccountAdjustmentsCreate(
              input: {
                customerId: $customerId,
                amount: $amount,
                note: $note,
                type: ISSUE
              }
            ) {
              customerCreditAccountAdjustment {
                id
                amount {
                  amount
                  currencyCode
                }
              }
              userErrors {
                field
                message
              }
            }
          }
        `;
  
        const variables = {
          customerId: `gid://shopify/Customer/${customerId}`,
          amount: {
            amount: amount.toString(),
            currencyCode: currency
          },
          note
        };
  
        const gqlResponse = await axios.post(
          `https://${this.shopifyStoreUrl}/admin/api/${this.apiVersion}/graphql.json`,
          { query, variables },
          {
            headers: {
              'X-Shopify-Access-Token': this.accessToken,
              'Content-Type': 'application/json'
            }
          }
        );
  
        const data = gqlResponse.data.data.customerCreditAccountAdjustmentsCreate;
  
        if (data.userErrors && data.userErrors.length > 0) {
          throw new Error(data.userErrors.map(e => e.message).join(', '));
        }
  
        console.log('✅ Store Credit created:', data.customerCreditAccountAdjustment.id);
  
        return {
          method: 'store_credit_transaction',
          transactionId: data.customerCreditAccountAdjustment.id
        };
        
    } catch (error) {
      console.error('Store Credit Transaction Error Details:', {
        status: error.response?.status,
        data: error.response?.data,
        message: error.message
      });
  
      throw new Error(`Failed to create store credit: ${error.response?.data?.errors || error.message}`);
    }
  }
  /**
 * Alternative method using storeCreditAccountCredit mutation
 */
  async createStoreCreditWithStoreCreditAPI(customerId, amount, currency, note) {
    try {
      const query = `
        mutation storeCreditAccountCredit($id: ID!, $creditInput: StoreCreditAccountCreditInput!) {
          storeCreditAccountCredit(id: $id, creditInput: $creditInput) {
            storeCreditAccountTransaction {
              id
              amount {
                amount
                currencyCode
              }
              account {
                id
                balance {
                  amount
                  currencyCode
                }
              }
            }
            userErrors {
              message
              field
            }
          }
        }
      `;

      const variables = {
        id: `gid://shopify/Customer/${customerId}`,
        creditInput: {
          creditAmount: {
            amount: amount.toString(),
            currencyCode: currency
          }
        }
      };

      const response = await axios.post(
        `https://${this.shopifyStoreUrl}/admin/api/${this.apiVersion}/graphql.json`,
        { query, variables },
        {
          headers: {
            'X-Shopify-Access-Token': this.accessToken,
            'Content-Type': 'application/json'
          }
        }
      );

      if (response.data.errors) {
        throw new Error(response.data.errors.map(e => e.message).join(', '));
      }

      const result = response.data.data.storeCreditAccountCredit;
      
      if (result.userErrors && result.userErrors.length > 0) {
        throw new Error(result.userErrors.map(e => e.message).join(', '));
      }

      console.log('✅ Store Credit created with storeCreditAccountCredit:', 
                  result.storeCreditAccountTransaction.id);

      return {
        method: 'store_credit_account_credit',
        transactionId: result.storeCreditAccountTransaction.id,
        newBalance: result.storeCreditAccountTransaction.account.balance.amount
      };

    } catch (error) {
      console.error('StoreCreditAccountCredit Error:', error);
      throw new Error(`storeCreditAccountCredit failed: ${error.message}`);
    }
  }
  

  /**
   * Get customer's store credit balance
   */
  async getStoreCreditBalance(customerId) {
    try {
      // Get store credit accounts for customer
      const response = await this.shopifyAPI.get('/store_credit_accounts.json', {
        params: {
          customer_id: customerId
        }
      });

      if (response.data.store_credit_accounts && response.data.store_credit_accounts.length > 0) {
        const account = response.data.store_credit_accounts[0];
        return {
          success: true,
          balance: parseFloat(account.balance) || 0,
          currency: account.currency || 'USD',
          accountId: account.id
        };
      }

      return {
        success: true,
        balance: 0,
        currency: 'USD',
        accountId: null
      };

    } catch (error) {
      console.error('Get store credit balance error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get customer details from Shopify
   */
  async getCustomer(customerId) {
    try {
      const response = await this.shopifyAPI.get(`/customers/${customerId}.json`);
      return response.data.customer;
    } catch (error) {
      if (error.response?.status === 404) {
        throw new Error(`Customer ${customerId} not found in Shopify`);
      }
      throw new Error(`Failed to fetch customer: ${error.message}`);
    }
  }

  /**
   * Test the store credit functionality
   */
  async testStoreCredit(customerId, testAmount = 1.00) {
    try {
      console.log('Testing store credit for customer:', customerId);
      
      // Test balance check
      const balanceBefore = await this.getStoreCreditBalance(customerId);
      console.log('Balance before:', balanceBefore);

      // Test creating store credit
      const result = await this.createStoreCredit({
        customerId: customerId,
        amount: testAmount,
        note: 'Test store credit'
      });

      if (result.success) {
        // Check balance after
        const balanceAfter = await this.getStoreCreditBalance(customerId);
        console.log('Balance after:', balanceAfter);
      }

      return result;

    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }
}

// Create and export singleton instance
export const shopifyStoreCreditService = new ShopifyStoreCreditService();
export default shopifyStoreCreditService;