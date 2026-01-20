// services/qrService.js
import QRCode from 'qr-image';
import sharp from 'sharp';
import { v4 as uuidv4 } from 'uuid';
import AWS from 'aws-sdk';
import crypto from 'crypto';
import { QRCode as QRCodeModel } from '../models/index.js';

// Configure AWS S3
const s3 = new AWS.S3({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION
});

export class QRService {
  /**
   * Generate QR code image and upload to S3
   */
  static async generateQRImage(uniqueCode, points) {
    try {
        console.log('🔄 Generating QR code for:', uniqueCode);
        
        // Create QR code data URL
        const qrData = `${process.env.SHOPIFY_STORE_URL || 'terpz-dev.myshopify.com'}/pages/claim/${uniqueCode}`;
        
        // Generate QR code as PNG buffer
        const qrBuffer = QRCode.imageSync(qrData, { 
            type: 'png',
            size: 8
        });
        
        if (!process.env.AWS_ACCESS_KEY_ID) {
            console.log('⚠️ AWS not configured, using local storage');
            const localPath = `./uploads/qr-codes/${uniqueCode}.png`;
            
            // Ensure uploads directory exists
            const fs = await import('fs');
            const path = await import('path');
            
            const dir = path.dirname(localPath);
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
            
            fs.writeFileSync(localPath, qrBuffer);
            
            return {
                image_url: `/uploads/qr-codes/${uniqueCode}.png`,
                s3_key: localPath,
                qr_data: qrData
            };
        } else {
            // Create S3 key
            const s3Key = `qr-codes/${uniqueCode}.png`;
            // Upload to S3
            const uploadParams = {
                Bucket: process.env.S3_BUCKET_NAME,
                Key: s3Key,
                Body: qrBuffer,
                ContentType: 'image/png',
                ACL: 'private'
            };

            console.log('📤 Uploading to S3...');
            const uploadResult = await s3.upload(uploadParams).promise();
            
            console.log('✅ QR code uploaded to S3:', uploadResult.Location);
            
            return {
                image_url: uploadResult.Location,
                s3_key: s3Key,
                qr_data: qrData
            };
        }
    } catch (error) {
      console.error('❌ QR generation error:', error);
      throw new Error(`Failed to generate QR code: ${error.message}`);
    }
  }

  /**
   * Generate unique QR code with collision detection
   */
  static async generateUniqueCode(maxRetries = 10) {
    const formats = [
      // Primary: Simple hex (optimal for scanning)
      () => crypto.randomBytes(14).toString('hex').toUpperCase(), // 28 chars
      
      // Fallback 1: Longer hex
      () => crypto.randomBytes(16).toString('hex').toUpperCase(), // 32 chars
      
      // Fallback 2: UUID-based (extremely low collision)
      () => uuidv4().replace(/-/g, '').toUpperCase(), // 32 chars
      
      // Fallback 3: Timestamp + random (last resort)
      () => {
        const timePart = Date.now().toString(36).toUpperCase();
        const randomPart = crypto.randomBytes(8).toString('hex').toUpperCase();
        return `T${timePart}-${randomPart}`;
      }
    ];

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        // Rotate through formats if we have many collisions
        const formatIndex = Math.min(Math.floor(attempt / 3), formats.length - 1);
        const generatedCode = formats[formatIndex]();

        // High-performance duplicate check
        const existingCode = await QRCodeModel.findOne({
          where: { unique_code: generatedCode },
          attributes: ['id'],
          raw: true,
          timeout: 5000
        });

        if (!existingCode) {
          if (attempt > 0) {
            console.log(`✅ Generated unique code (attempt ${attempt + 1}, format ${formatIndex + 1}): ${generatedCode}`);
          }
          return generatedCode;
        }

        if (attempt === 0) {
          console.warn(`🔄 Collision detected, trying different formats...`);
        }

      } catch (error) {
        console.error(`❌ Attempt ${attempt + 1} failed:`, error.message);
        
        // If database is struggling, wait before retry
        if (error.name === 'SequelizeDatabaseError') {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
    }

    throw new Error(`❌ CRITICAL: Failed to generate unique QR code after ${maxRetries} attempts. Database may have too many collisions.`);
  }

  /**
   * Generate multiple QR codes in bulk with database storage
   */
  static async generateBulkQRCodes(quantity, points) {
    const results = {
      success: true,
      generated: 0,
      failed: 0,
      codes: [], // This should contain the actual QR code objects
      failures: []
    };
    
    console.log(`🚀 Starting bulk QR generation: ${quantity} codes with ${points} points each`);
    
    for (let i = 0; i < quantity; i++) {
      try {
        // Generate unique code - MAKE SURE TO AWAIT THIS
        const uniqueCode = await this.generateUniqueCode();
        
        console.log(`🔄 Processing QR code ${i + 1}/${quantity}: ${uniqueCode}`);
        
        // Generate QR image
        const qrData = await this.generateQRImage(uniqueCode, points);
        
        // Create QR code in database
        const qrCodeRecord = await QRCodeModel.create({
          unique_code: uniqueCode,
          points: points,
          status: 'active',
          image_url: qrData.image_url,
          s3_key: qrData.s3_key,
          qr_data: qrData.qr_data,
          is_used: false,
          created_at: new Date(),
          updated_at: new Date()
        });

        // Push the actual database record to codes array
        results.codes.push(qrCodeRecord);
        results.generated++;
        
        console.log(`✅ Successfully created QR code ${i + 1}: ${uniqueCode}`);

        // Small delay to avoid overwhelming the system
        if (i % 10 === 0 && i < quantity - 1) {
          await new Promise(resolve => setTimeout(resolve, 50));
        }

      } catch (error) {
        console.error(`❌ Failed to generate QR code ${i + 1}:`, error.message);
        results.failed++;
        results.failures.push({
          index: i + 1,
          error: error.message
        });
        // Continue with next QR code even if one fails
      }
    }
    
    console.log(`🎉 Bulk generation completed: ${results.generated} successful, ${results.failed} failed`);
    
    // Return the results in the format expected by frontend
    return {
      success: results.generated > 0,
      generated: results.generated,
      failed: results.failed,
      codes: results.codes,
      failures: results.failures
    };
  }

  /**
   * Simple method for testing - generates codes without images
   */
  static async generateBulkQRCodesSimple(quantity, points) {
    const results = {
      success: true,
      generated: 0,
      failed: 0,
      codes: [],
      failures: []
    };
    
    for (let i = 0; i < quantity; i++) {
      try {
        const uniqueCode = await this.generateUniqueCode();
        
        // Create simple QR code without image generation for testing
        const qrCodeRecord = await QRCodeModel.create({
          unique_code: uniqueCode,
          points: points,
          status: 'active',
          image_url: null,
          s3_key: null,
          qr_data: JSON.stringify({
            code: uniqueCode,
            points: points,
            createdAt: new Date().toISOString()
          }),
          is_used: false,
          created_at: new Date(),
          updated_at: new Date()
        });

        results.codes.push(qrCodeRecord);
        results.generated++;
        console.log(`✅ Created QR code ${i + 1}: ${uniqueCode}`);

      } catch (error) {
        console.error(`❌ Failed to generate QR code ${i + 1}:`, error.message);
        results.failed++;
        results.failures.push({
          index: i + 1,
          error: error.message
        });
      }
    }
    
    return results;
  }
}