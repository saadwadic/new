import { QRCode, Redemption } from '../models/index.js';
import { QRService } from '../services/qrService.js';
import { Op } from 'sequelize';
import PDFDocument from 'pdfkit';
import { Parser } from '@json2csv/plainjs';
import axios from 'axios';

export const qrController = {
  // Generate single QR code
  generateQRCode: async (req, res) => {
    try {
      const { points = 1 } = req.body;
      
      console.log('🎯 Generating single QR code with points:', points);

      // Generate QR code with image
      const uniqueCode = QRService.generateUniqueCode();
      const qrData = await QRService.generateQRImage(uniqueCode, points);
      
      // Save to database
      const qrCode = await QRCode.create({
        unique_code: uniqueCode,
        points: parseInt(points),
        status: 'active',
        image_url: qrData.image_url,
        s3_key: qrData.s3_key
      });

      console.log('✅ QR code generated successfully:', qrCode.unique_code);

      res.status(201).json({
        success: true,
        message: 'QR code generated successfully',
        data: qrCode
      });
    } catch (error) {
      console.error('Generate QR error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to generate QR code',
        message: error.message
      });
    }
  },

  // Generate bulk QR codes with time estimation
  async generateBulkQRCodes(req, res) {
    try {
      const { quantity, points } = req.body;

      // Validate input
      if (!quantity || !points) {
        return res.status(400).json({
          success: false,
          error: 'Quantity and points are required'
        });
      }

      if (quantity > 1000) {
        return res.status(400).json({
          success: false,
          error: 'Maximum quantity is 1000'
        });
      }
      if (points > 1000) {
        return res.status(400).json({
          success: false,
          error: 'Maximum points can be assigned is 1000'
        });
      }
      if (quantity < 1) {
        return res.status(400).json({
          success: false,
          error: 'Minimum quantity is 1'
        });
      }
      if (points < 1) {
        return res.status(400).json({
          success: false,
          error: 'Minimum points can be assigned is 1'
        });
      }

      console.log(`Starting bulk QR generation: ${quantity} codes with ${points} points each`);
      
      const estimatedTime = Math.max(3, quantity * 0.1);
      console.log(`⏱️ Estimated generation time: ${estimatedTime} seconds`);

      // Generate QR codes
      const result = await QRService.generateBulkQRCodes(quantity, points);

      // Format response to match frontend expectations
      const response = {
        success: true,
        message: `${result.generated} QR codes generated successfully${result.failed > 0 ? ` (${result.failed} failed)` : ''}`,
        data: result.codes, // Array of generated QR codes
        count: result.generated, // Total successful generations
        generated: result.generated, // For frontend progress
        failed: result.failed, // For frontend progress
        estimatedTime: `${estimatedTime} seconds`,
        stats: {
          total: quantity,
          success: result.generated,
          failed: result.failed
        }
      };

      console.log(`✅ Bulk QR generation completed:`, response);

      res.json(response);

    } catch (error) {
      console.error('Bulk QR generation error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Internal server error during QR generation',
        generated: 0,
        failed: 0
      });
    }
  },

  // Get all QR codes with enhanced pagination
  getAllQRCodes: async (req, res) => {
    try {
      const { page = 1, limit = 10, status, search } = req.query;
      const offset = (page - 1) * limit;

      const whereClause = {};
      if (status && status !== 'all') {
        whereClause.status = status;
      }

      if (search) {
        whereClause.unique_code = {
          [Op.iLike]: `%${search}%`
        };
      }

      const { count, rows } = await QRCode.findAndCountAll({
        where: whereClause,
        include: [{
          model: Redemption,
          as: 'redemptions',
          attributes: ['customer_email', 'created_at', 'points_rewarded']
        }],
        order: [['created_at', 'DESC']],
        limit: parseInt(limit),
        offset: parseInt(offset)
      });

      const totalPages = Math.ceil(count / limit);

      res.json({
        success: true,
        data: rows,
        pagination: {
          currentPage: parseInt(page),
          totalPages: totalPages,
          totalItems: count,
          itemsPerPage: parseInt(limit),
          hasNext: page < totalPages,
          hasPrev: page > 1
        },
        filters: {
          status: status || 'all',
          search: search || '',
          limit: parseInt(limit)
        }
      });
    } catch (error) {
      console.error('Get QR codes error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch QR codes',
        message: error.message
      });
    }
  },

  // Get QR codes for admin panel (with filters)
  getQRCodesForAdmin: async (req, res) => {
    try {
      const { 
        page = 1, 
        limit = 10, 
        status = 'all', 
        search = '' 
      } = req.query;
      
      const offset = (page - 1) * limit;

      // Build where clause
      const whereClause = {};
      
      if (status && status !== 'all') {
        whereClause.status = status;
      }

      if (search) {
        whereClause[Op.or] = [
          { unique_code: { [Op.iLike]: `%${search}%` } },
          { id: { [Op.eq]: isNaN(search) ? -1 : parseInt(search) } }
        ];
      }

      const { count, rows } = await QRCode.findAndCountAll({
        where: whereClause,
        include: [{
          model: Redemption,
          as: 'redemptions',
          attributes: ['id', 'customer_email', 'customer_id', 'created_at', 'points_rewarded'],
          required: false
        }],
        order: [['created_at', 'DESC']],
        limit: parseInt(limit),
        offset: parseInt(offset),
        distinct: true
      });

      const totalPages = Math.ceil(count / limit);

      res.json({
        success: true,
        data: rows,
        pagination: {
          currentPage: parseInt(page),
          totalPages: totalPages,
          totalItems: count,
          itemsPerPage: parseInt(limit),
          hasNext: parseInt(page) < totalPages,
          hasPrev: parseInt(page) > 1
        },
        filters: {
          status: status,
          search: search,
          limit: parseInt(limit)
        }
      });

    } catch (error) {
      console.error('Get QR codes for admin error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch QR codes',
        message: error.message
      });
    }
  },

  // Get single QR code by ID
  getQRCodeById: async (req, res) => {
    try {
      const { id } = req.params;
      
      const qrCode = await QRCode.findByPk(id, {
        include: [{
          model: Redemption,
          as: 'redemptions',
          attributes: ['id', 'customer_email', 'customer_id', 'created_at', 'points_rewarded', 'user_agent', 'ip_address']
        }]
      });

      if (!qrCode) {
        return res.status(404).json({
          success: false,
          error: 'QR code not found'
        });
      }

      res.json({
        success: true,
        data: qrCode
      });
    } catch (error) {
      console.error('Get QR by ID error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch QR code',
        message: error.message
      });
    }
  },

  // Update QR code points
  updateQRPoints: async (req, res) => {
    try {
      const { id } = req.params;
      const { points } = req.body;

      const qrCode = await QRCode.findByPk(id);
      
      if (!qrCode) {
        return res.status(404).json({
          success: false,
          error: 'QR code not found'
        });
      }

      if (qrCode.status === 'redeemed') {
        return res.status(400).json({
          success: false,
          error: 'Cannot update points of redeemed QR code'
        });
      }

      await qrCode.update({ 
        points: parseInt(points),
        updated_at: new Date()
      });

      res.json({
        success: true,
        message: 'QR code points updated successfully',
        data: qrCode
      });
    } catch (error) {
      console.error('Update QR points error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update QR code points',
        message: error.message
      });
    }
  },

  // Delete QR code
  deleteQRCode: async (req, res) => {
    try {
      const { id } = req.params;

      const qrCode = await QRCode.findByPk(id);
      
      if (!qrCode) {
        return res.status(404).json({
          success: false,
          error: 'QR code not found'
        });
      }

      // Check if QR code has been redeemed
      if (qrCode.status === 'redeemed') {
        return res.status(400).json({
          success: false,
          error: 'Cannot delete redeemed QR code'
        });
      }

      await qrCode.destroy();

      res.json({
        success: true,
        message: 'QR code deleted successfully'
      });
    } catch (error) {
      console.error('Delete QR error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to delete QR code',
        message: error.message
      });
    }
  },

  // Get QR code statistics
  getQRStats: async (req, res) => {
    try {
      const totalQRCodes = await QRCode.count();
      const activeQRCodes = await QRCode.count({ where: { status: 'active' } });
      const redeemedQRCodes = await QRCode.count({ where: { status: 'redeemed' } });
      const expiredQRCodes = await QRCode.count({ where: { status: 'expired' } });

      // Recent generations (last 24 hours)
      const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const recentGenerations = await QRCode.count({
        where: {
          created_at: {
            [Op.gte]: twentyFourHoursAgo
          }
        }
      });

      res.json({
        success: true,
        data: {
          total: totalQRCodes,
          active: activeQRCodes,
          redeemed: redeemedQRCodes,
          expired: expiredQRCodes,
          recentGenerations: recentGenerations
        }
      });
    } catch (error) {
      console.error('Get QR stats error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch QR statistics',
        message: error.message
      });
    }
  }
};

// Helper function to calculate estimated generation time
function calculateEstimatedTime(quantity) {
  const baseTimePerCode = 0.15; // seconds per code (adjust based on your system performance)
  const overheadTime = 2; // seconds for setup and teardown
  
  const totalSeconds = Math.ceil((quantity * baseTimePerCode) + overheadTime);
  
  if (totalSeconds < 60) {
    return `${totalSeconds} seconds`;
  } else {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    
    if (minutes === 1) {
      return seconds > 0 ? `1 minute ${seconds} seconds` : '1 minute';
    } else {
      return seconds > 0 ? `${minutes} minutes ${seconds} seconds` : `${minutes} minutes`;
    }
  }
}

export const generatePDF = async (req, res) => {
  try {
      console.log('Generate PDF called with:', req.body);
      const { range, perPage = 8 } = req.body;

      if (!range || !range.start || !range.end) {
          return res.status(400).json({ error: 'Range is required' });
      }

      const startId = range.start;
      const endId = range.end;

      if (startId > endId) {
          return res.status(400).json({ error: 'Start ID cannot be greater than End ID' });
      }

      if (endId - startId > 1000) {
          return res.status(400).json({ error: 'Maximum range allowed is 1000 QR codes' });
      }

      // Get QR codes by ID range
      const qrCodes = await QRCode.findAll({
          where: {
              id: {
                  [Op.between]: [startId, endId]
              },
              image_url: {
                  [Op.ne]: null // Only include QR codes with images
              }
          },
          attributes: ['id', 'unique_code', 'points', 'status', 'image_url', 'created_at'],
          order: [['id', 'ASC']] // Order by ID to maintain the range order
      });

      if (qrCodes.length === 0) {
          return res.status(404).json({ 
              error: 'No QR codes with images found in the specified ID range' 
          });
      }

      console.log(`Generating PDF for ${qrCodes.length} QR codes with images`);

      const doc = new PDFDocument({ 
          margin: 20, // Reduced margin to fit more QR codes
          size: 'A4',
          layout: 'portrait'
      });
      
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 
          `attachment; filename="qr-codes-${startId}-${endId}-${Date.now()}.pdf"`);
      
      doc.pipe(res);

      // Optimized layout for 96px QR codes
      const pageWidth = doc.page.width - 40; // Account for margins (20px each side)
      const pageHeight = doc.page.height - 40;
      
      const qrSize = 96; // Fixed 96px size as requested
      const textHeight = 20; // Space for points text
      const totalBlockHeight = qrSize + textHeight + 10; // QR + text + spacing
      
      // Calculate maximum number of QR codes that can fit
      const codesPerRow = Math.floor(pageWidth / qrSize);
      const codesPerColumn = Math.floor(pageHeight / totalBlockHeight);
      const codesPerPage = codesPerRow * codesPerColumn;
      
      console.log(`Layout: ${codesPerRow} per row, ${codesPerColumn} per column, ${codesPerPage} per page`);
      
      // Calculate equal spacing
      const horizontalSpacing = (pageWidth - (codesPerRow * qrSize)) / (codesPerRow + 1);
      const verticalSpacing = (pageHeight - (codesPerColumn * totalBlockHeight)) / (codesPerColumn + 1);

      let currentPage = 0;
      let currentY = 40;

      for (let i = 0; i < qrCodes.length; i++) {
          const qrCode = qrCodes[i];
          const positionInPage = i % codesPerPage;
          
          // Start new page if needed
          if (positionInPage === 0 && i > 0) {
              doc.addPage();
              currentPage++;
              currentY = 40;
          }

          const row = Math.floor(positionInPage / codesPerRow);
          const col = positionInPage % codesPerRow;
          
          // Calculate position with equal spacing
          const x = horizontalSpacing + (col * (qrSize + horizontalSpacing));
          const y = currentY + (row * (totalBlockHeight + verticalSpacing));

          await addQRCodeToPDF(doc, qrCode, x, y, qrSize);
      }
      
      doc.end();

  } catch (error) {
      console.error('PDF Generation Error:', error);
      res.status(500).json({ error: 'Failed to generate PDF: ' + error.message });
  }
};

async function addQRCodeToPDF(doc, qrCode, x, y, qrSize) {
    try {
        // Add QR Code Image from S3
        if (qrCode.image_url && qrCode.image_url.startsWith('https://')) {
            try {
                // Fetch image from S3
                const response = await axios({
                    method: 'GET',
                    url: qrCode.image_url,
                    responseType: 'arraybuffer',
                    timeout: 10000
                });

                if (response.status === 200) {
                    const imageBuffer = Buffer.from(response.data);
                    
                    // Add image to PDF - centered in the available space
                    doc.image(imageBuffer, x, y, {
                        width: qrSize,
                        height: qrSize,
                        fit: [qrSize, qrSize],
                        align: 'center',
                        valign: 'center'
                    });
                    
                    console.log(`✓ Successfully added image for QR ID: ${qrCode.id}`);
                } else {
                    throw new Error(`HTTP ${response.status}`);
                }
                
            } catch (imageError) {
                console.warn(`✗ Could not load S3 image for QR ID ${qrCode.id}:`, imageError.message);
                drawQRPlaceholder(doc, qrCode, x, y, qrSize);
            }
        } else {
            drawQRPlaceholder(doc, qrCode, x, y, qrSize);
        }

        // Add points below the QR code - centered
        const pointsY = y + qrSize + 8;
        
        doc.fontSize(10) // Slightly smaller font for better fit
           .fillColor('#000000')
           .text(`${qrCode.points} PTS`, x, pointsY, {
               width: qrSize,
               align: 'center'
           });

    } catch (error) {
        console.error(`Error adding QR code ID ${qrCode.id} to PDF:`, error);
        drawQRPlaceholder(doc, qrCode, x, y, qrSize);
    }
}

function drawQRPlaceholder(doc, qrCode, x, y, qrSize) {
    // Draw placeholder border
    doc.rect(x, y, qrSize, qrSize)
       .strokeColor('#cccccc')
       .lineWidth(1)
       .stroke();
    
    // Placeholder text
    const centerX = x + (qrSize / 2);
    const centerY = y + (qrSize / 2);
    
    doc.fontSize(8) // Smaller font for placeholder
       .fillColor('#999999')
       .text('QR CODE', centerX, centerY - 6, {
           align: 'center',
           width: qrSize
       });
    
    // Still show points even for placeholder
    const pointsY = y + qrSize + 8;
    doc.fontSize(10)
       .fillColor('#000000')
       .text(`${qrCode.points} PTS`, x, pointsY, {
           width: qrSize,
           align: 'center'
       });
}

export const exportCSV = async (req, res) => {
  try {
      console.log('Export CSV called');
      const { qrCodeIds, allSelected, filters = {}, dateRange = {} } = req.body;
      
      let whereClause = {};
      
      if (allSelected) {
          if (filters.status && filters.status !== 'all') {
              whereClause.status = filters.status;
          }
          if (filters.search) {
              whereClause.unique_code = { [Op.iLike]: `%${filters.search}%` };
          }
      } else {
          if (!qrCodeIds || qrCodeIds.length === 0) {
              return res.status(400).json({ error: 'No QR codes selected' });
          }
          whereClause.id = { [Op.in]: qrCodeIds };
      }

      // Date range filter
      if (dateRange.startDate || dateRange.endDate) {
          whereClause.created_at = {};
          if (dateRange.startDate) {
              whereClause.created_at[Op.gte] = new Date(dateRange.startDate);
          }
          if (dateRange.endDate) {
              const endDate = new Date(dateRange.endDate);
              endDate.setHours(23, 59, 59, 999);
              whereClause.created_at[Op.lte] = endDate;
          }
      }

      const qrCodes = await QRCode.findAll({
          where: whereClause,
          include: [{
              model: Redemption,
              as: 'redemptions',
              required: false
          }],
          order: [['created_at', 'DESC']]
      });
      
      if (qrCodes.length === 0) {
          return res.status(404).json({ error: 'No QR codes found' });
      }

      const fields = [
          { label: 'Serial No', value: 'serial_number' },
          { label: 'QR Code', value: 'unique_code' },
          { label: 'Points', value: 'points' },
          { label: 'Status', value: 'status' },
          { label: 'Created At', value: 'created_at' },
          { label: 'Image URL', value: 'image_url' },
          { label: 'Redeemed At', value: 'redemptions.0.created_at' },
          { label: 'Customer Email', value: 'redemptions.0.customer_email' },
          { label: 'Points Rewarded', value: 'redemptions.0.points_rewarded' }
      ];

      const parser = new Parser({ fields });
      
      const csvData = qrCodes.map((qr, index) => {
          const redemption = qr.redemptions && qr.redemptions.length > 0 ? qr.redemptions[0] : null;
          
          return {
              serial_number: index + 1,
              unique_code: qr.unique_code,
              points: qr.points,
              status: qr.status,
              created_at: qr.created_at ? qr.created_at.toLocaleString() : 'N/A',
              image_url: qr.image_url || 'No Image',
              'redemptions.0.created_at': redemption && redemption.created_at ? redemption.created_at.toLocaleString() : 'Not Redeemed',
              'redemptions.0.customer_email': redemption && redemption.customer_email ? redemption.customer_email : 'N/A',
              'redemptions.0.points_rewarded': redemption && redemption.points_rewarded ? redemption.points_rewarded : '0'
          };
      });

      const csv = parser.parse(csvData);

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="qr-codes-${Date.now()}.csv"`);
      res.send(csv);

  } catch (error) {
      console.error('CSV Export Error:', error);
      res.status(500).json({ error: 'Failed to export CSV: ' + error.message });
  }
};