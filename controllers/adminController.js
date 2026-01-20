import { AdminUser, PointsConfig } from '../models/index.js';
import jwt from 'jsonwebtoken';

export const adminController = {
  // Admin login
login: async (req, res) => {
    try {
      const { email, password } = req.body;
  
      const admin = await AdminUser.findOne({ where: { email } });
      
      if (!admin || !(await admin.validatePassword(password))) {
        return res.status(401).json({
          success: false,
          error: 'Invalid email or password'
        });
      }
  
      const token = jwt.sign(
        { 
          id: admin.id, 
          email: admin.email, 
          role: admin.role 
        },
        process.env.JWT_SECRET || 'fallback-secret',
        { expiresIn: '7d' }
      );
  
      // Set HTTP-only cookie for web views
      res.cookie('adminToken', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      });
  
      res.json({
        success: true,
        message: 'Login successful',
        data: {
          token, // Also return token for API clients
          admin: {
            id: admin.id,
            name: admin.name,
            email: admin.email,
            role: admin.role
          }
        }
      });
    } catch (error) {
      console.error('Admin login error:', error);
      res.status(500).json({
        success: false,
        error: 'Login failed',
        message: error.message
      });
    }
  },

  // Get points configuration
  getPointsConfig: async (req, res) => {
    try {
      const config = await PointsConfig.findOne({ 
        where: { is_active: true } 
      });

      res.json({
        success: true,
        data: config
      });
    } catch (error) {
      console.error('Get points config error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch points configuration',
        message: error.message
      });
    }
  },

  // Update points configuration
  updatePointsConfig: async (req, res) => {
    try {
      const { point_value } = req.body;

      let config = await PointsConfig.findOne({ 
        where: { is_active: true } 
      });

      if (!config) {
        config = await PointsConfig.create({
          point_value: parseFloat(point_value),
          is_active: true
        });
      } else {
        await config.update({ point_value: parseFloat(point_value) });
      }

      res.json({
        success: true,
        message: 'Points configuration updated successfully',
        data: config
      });
    } catch (error) {
      console.error('Update points config error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update points configuration',
        message: error.message
      });
    }
  },

  // Get dashboard stats
  getDashboardStats: async (req, res) => {
    try {
      const totalQRCodes = await QRCode.count();
      const activeQRCodes = await QRCode.count({ where: { status: 'active' } });
      const redeemedQRCodes = await QRCode.count({ where: { status: 'redeemed' } });
      const totalRedemptions = await Redemption.count();
      
      // Get recent redemptions
      const recentRedemptions = await Redemption.findAll({
        include: [{
          model: QRCode,
          as: 'qr_code',
          attributes: ['unique_code']
        }],
        order: [['created_at', 'DESC']],
        limit: 5
      });

      res.json({
        success: true,
        data: {
          stats: {
            total_qr_codes: totalQRCodes,
            active_qr_codes: activeQRCodes,
            redeemed_qr_codes: redeemedQRCodes,
            total_redemptions: totalRedemptions
          },
          recent_redemptions: recentRedemptions
        }
      });
    } catch (error) {
      console.error('Get dashboard stats error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch dashboard stats',
        message: error.message
      });
    }
  }
};