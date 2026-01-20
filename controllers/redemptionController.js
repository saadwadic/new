import { Redemption, QRCode, PointsConfig } from '../models/index.js';
import { shopifyStoreCreditService } from '../services/shopifyService.js';
import { sequelize } from '../config/database.js';

export const redemptionController = {
  // Get all redemptions
  getAllRedemptions: async (req, res) => {
    try {
      const { page = 1, limit = 10, customer_id } = req.query;
      const offset = (page - 1) * limit;

      const whereClause = {};
      if (customer_id) {
        whereClause.customer_id = customer_id;
      }

      const { count, rows } = await Redemption.findAndCountAll({
        where: whereClause,
        include: [{
          model: QRCode,
          as: 'qr_code',
          attributes: ['unique_code', 'points']
        }],
        order: [['created_at', 'DESC']],
        limit: parseInt(limit),
        offset: parseInt(offset)
      });

      res.json({
        success: true,
        data: rows,
        pagination: {
          current: parseInt(page),
          total: Math.ceil(count / limit),
          totalItems: count,
          itemsPerPage: parseInt(limit)
        }
      });
    } catch (error) {
      console.error('Get redemptions error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch redemptions',
        message: error.message
      });
    }
  },

  // Validate QR code for redemption
  validateQRCode: async (req, res) => {
    try {
      const { qr_code, customer_id, customer_email } = req.body;

      const qrCode = await QRCode.findOne({
        where: { 
          unique_code: qr_code,
          status: 'active'
        }
      });

      if (!qrCode) {
        return res.status(404).json({
          success: false,
          error: 'Invalid or already redeemed QR code'
        });
      }

      // Get points conversion rate
      const pointsConfig = await PointsConfig.findOne({ 
        where: { is_active: true } 
      });
      const creditAmount = qrCode.points * pointsConfig.point_value;

      res.json({
        success: true,
        data: {
          qr_code: qrCode,
          points: qrCode.points,
          credit_amount: creditAmount,
          customer_id: customer_id,
          customer_email: customer_email
        }
      });
    } catch (error) {
      console.error('Validate QR error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to validate QR code',
        message: error.message
      });
    }
  },

  // Process redemption
  processRedemption: async (req, res) => {
    try {
      const { qr_code_id, customer_id, customer_email, points, credit_amount, ip_address, user_agent } = req.body;

      // Start transaction
      const transaction = await sequelize.transaction();

      try {
        // Update QR code status
        const qrCode = await QRCode.findByPk(qr_code_id, { transaction });
        if (!qrCode || qrCode.status !== 'active') {
          throw new Error('QR code not available for redemption');
        }

        await qrCode.update({ status: 'redeemed' }, { transaction });

        // Create redemption record
        const redemption = await Redemption.create({
          qr_code_id,
          customer_id,
          customer_email,
          points_rewarded: points,
          credit_amount,
          ip_address: ip_address || req.ip,
          user_agent: user_agent || req.get('User-Agent')
        }, { transaction });

        await transaction.commit();

        res.json({
          success: true,
          message: 'Redemption processed successfully',
          data: {
            redemption: redemption,
            points_awarded: points,
            credit_amount: credit_amount
          }
        });

      } catch (error) {
        await transaction.rollback();
        throw error;
      }

    } catch (error) {
      console.error('Process redemption error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to process redemption',
        message: error.message
      });
    }
  },

  validateAndRedeemQR: async (req, res) => {
    const transaction = await sequelize.transaction();
    
    try {
      const { qr_code, customer_id, customer_email, ip_address, user_agent } = req.body;

      // Validate required parameters
      if (!qr_code || !customer_id) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          error: 'QR code and customer ID are required'
        });
      }

      // Step 1: QR Code Validation
      const qrCode = await QRCode.findOne({
        where: { 
          unique_code: qr_code,
          status: 'active'
        },
        transaction
      });

      if (!qrCode) {
        await transaction.rollback();
        return res.status(404).json({
          success: false,
          error: 'Invalid or already redeemed QR code'
        });
      }

      // Step 2: Get points conversion rate
      const pointsConfig = await PointsConfig.findOne({ 
        where: { is_active: true },
        transaction
      });
      
      if (!pointsConfig) {
        await transaction.rollback();
        return res.status(500).json({
          success: false,
          error: 'Points configuration not found'
        });
      }

      const creditAmount = qrCode.points * pointsConfig.point_value;

      // Step 3: Update QR code status to redeemed
      await QRCode.update(
        { status: 'redeemed' },
        { 
          where: { id: qrCode.id },
          transaction 
        }
      );

      // Step 4: Create redemption record
      const redemption = await Redemption.create({
        qr_code_id: qrCode.id,
        customer_id,
        customer_email,
        points_rewarded: qrCode.points,
        credit_amount: creditAmount,
        ip_address: ip_address || req.ip,
        user_agent: user_agent || req.get('User-Agent'),
        status: 'completed'
      }, { transaction });

      // Step 5: Create Shopify Store Credit
      let shopifyResult;
      try {
        shopifyResult = await shopifyStoreCreditService.createStoreCredit({
          customerId: customer_id,
          amount: creditAmount,
          currency: 'USD', // Adjust as needed
          note: `QR Code redemption - ${qrCode.points} points (Code: ${qr_code})`
        });

        if (!shopifyResult.success) {
          throw new Error(shopifyResult.message);
        }

        // Update redemption record with Shopify reference
        await Redemption.update(
          { 
            shopify_transaction_id: shopifyResult.transactionId,
            status: 'shopify_processed'
          },
          { 
            where: { id: redemption.id },
            transaction 
          }
        );

      } catch (shopifyError) {
        // Mark redemption as failed for Shopify
        await Redemption.update(
          { status: 'shopify_failed', error_message: shopifyError.message },
          { 
            where: { id: redemption.id },
            transaction 
          }
        );
        throw new Error(`Shopify store credit creation failed: ${shopifyError.message}`);
      }

      // Commit transaction if all steps successful
      await transaction.commit();

      // Success response
      res.json({
        success: true,
        message: `Successfully redeemed ${qrCode.points} points. $${creditAmount.toFixed(2)} store credit has been added to your account.`,
        data: {
          redemption_id: redemption.id,
          points_redeemed: qrCode.points,
          store_credit_added: creditAmount,
          shopify_transaction_id: shopifyResult.transactionId,
          customer_id: customer_id,
          customer_email: customer_email
        }
      });

    } catch (error) {
      await transaction.rollback();
      console.error('QR Code redemption error:', error);
      
      res.status(500).json({
        success: false,
        error: 'Failed to process QR code redemption',
        message: error.message
      });
    }
  },

};