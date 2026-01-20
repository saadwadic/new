import express from 'express';
import jwt from 'jsonwebtoken';
import { Op } from 'sequelize';
import { QRCode, Redemption, PointsConfig, AdminUser } from '../models/index.js';
import { qrController, generatePDF, exportCSV } from '../controllers/qrController.js';

const router = express.Router();

// Simple auth middleware
const authenticateAdmin = async (req, res, next) => {
  try {
    console.log('Checking authentication...');
    const token = req.cookies.adminToken;
    
    if (!token) {
      console.log('No token found, redirecting to login');
      return res.redirect('/admin/login');
    }

    console.log('Token found, verifying...');
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret');
    console.log('Token decoded:', decoded);
    
    const admin = await AdminUser.findByPk(decoded.id);
    
    if (!admin) {
      console.log('Admin not found in database');
      res.clearCookie('adminToken');
      return res.redirect('/admin/login');
    }

    console.log('Admin authenticated:', admin.email);
    req.admin = admin;
    next();
  } catch (error) {
    console.error('Auth error:', error);
    res.clearCookie('adminToken');
    return res.redirect('/admin/login');
  }
};

// Admin login page
router.get('/login', (req, res) => {
  console.log('Rendering login page');
  res.render('admin/login', { 
    title: 'Admin Login'
  });
});

// Admin dashboard
router.get('/', authenticateAdmin, async (req, res) => {
  try {
    console.log('Loading dashboard for:', req.admin.email);
    
    // Get basic stats
    const totalQRCodes = await QRCode.count();
    const activeQRCodes = await QRCode.count({ where: { status: 'active' } });
    const redeemedQRCodes = await QRCode.count({ where: { status: 'redeemed' } });
    const totalRedemptions = await Redemption.count();
    
    console.log('Stats loaded:', { totalQRCodes, activeQRCodes, redeemedQRCodes, totalRedemptions });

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

    console.log('Rendering dashboard...');
    res.render('admin/dashboard', {
      title: 'Dashboard',
      admin: req.admin,
      stats: {
        total_qr_codes: totalQRCodes,
        active_qr_codes: activeQRCodes,
        redeemed_qr_codes: redeemedQRCodes,
        total_redemptions: totalRedemptions
      },
      recentRedemptions
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    // Use simple error response instead of rendering error view
    res.status(500).send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Dashboard Error - Terpz Admin</title>
        <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
      </head>
      <body class="bg-light">
        <div class="container mt-5">
          <div class="alert alert-danger">
            <h4>Dashboard Error</h4>
            <p>${error.message}</p>
            <a href="/admin/login" class="btn btn-primary">Login Again</a>
          </div>
        </div>
      </body>
      </html>
    `);
  }
});

// Simple generate QR page
router.get('/generate-qr', authenticateAdmin, (req, res) => {
  res.render('admin/generate-qr', {
    title: 'Generate QR Codes',
    admin: req.admin
  });
});

// Helper function to build pagination URLs
const buildPaginationUrl = (page, filters) => {
  const params = new URLSearchParams();
  params.append('page', page);
  
  if (filters.status && filters.status !== 'all') {
    params.append('status', filters.status);
  }
  
  if (filters.search) {
    params.append('search', filters.search);
  }
  
  if (filters.limit && filters.limit != 10) {
    params.append('limit', filters.limit);
  }
  
  return '/admin/qr-codes?' + params.toString();
};

// QR Codes Management Page with Pagination
router.get('/qr-codes', authenticateAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 10, status = 'all', search = '' } = req.query;
    const offset = (page - 1) * parseInt(limit);

    // Build where clause
    const whereClause = {};
    
    if (status && status !== 'all') {
      whereClause.status = status;
    }
    
    if (search) {
      const cleanSearch = search.trim().replace(/\s+/g, ' ');

      // Fix: Only search by unique_code, ID and points
      whereClause[Op.or] = [
        // Search by unique_code (string)
        { unique_code: { [Op.iLike]: `%${cleanSearch}%` } },
        // Search by points (numeric)
        ...(isNaN(cleanSearch) ? [] : [{ points: parseInt(cleanSearch) }]),
        ...(isNaN(cleanSearch) ? [] : [{ id: parseInt(cleanSearch) }])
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
      offset: offset,
      distinct: true
    });

    const totalPages = Math.ceil(count / parseInt(limit));
    
    const filters = {
      status: status,
      search: search,
      limit: parseInt(limit)
    };

    // Calculate showing range
    const startItem = count > 0 ? offset + 1 : 0;
    const endItem = Math.min(offset + parseInt(limit), count);

    res.render('admin/qr-codes', {
      title: 'QR Codes Management',
      admin: req.admin,
      qrCodes: rows,
      pagination: {
        currentPage: parseInt(page),
        totalPages: totalPages,
        totalItems: count,
        itemsPerPage: parseInt(limit),
        hasNext: parseInt(page) < totalPages,
        hasPrev: parseInt(page) > 1,
        startItem: startItem,
        endItem: endItem
      },
      filters: filters,
      buildPaginationUrl: (page) => buildPaginationUrl(page, filters)
    });

  } catch (error) {
    console.error('QR codes page error:', error);
    
    const filters = {
      status: req.query.status || 'all',
      search: req.query.search || '',
      limit: parseInt(req.query.limit) || 10
    };
    
    res.render('admin/qr-codes', {
      title: 'QR Codes Management',
      admin: req.admin,
      qrCodes: [],
      pagination: {
        currentPage: 1,
        totalPages: 1,
        totalItems: 0,
        itemsPerPage: 10,
        hasNext: false,
        hasPrev: false,
        startItem: 0,
        endItem: 0
      },
      filters: filters,
      buildPaginationUrl: (page) => buildPaginationUrl(page, filters),
      error: error.message
    });
  }
});

// Enhanced redemptions page with pagination, search, and detail view
router.get('/redemptions', authenticateAdmin, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const search = req.query.search || '';
    const offset = (page - 1) * limit;

    // Build search conditions
    let whereClause = {};
    let includeClause = [{
      model: QRCode,
      as: 'qr_code',
      attributes: ['unique_code', 'points', 'created_at']
    }];

    if (search) {
      const cleanSearch = search.trim().replace(/\s+/g, ' ');
      whereClause = {
        [Op.or]: [
          { customer_email: { [Op.like]: `%${cleanSearch}%` } },
          { customer_id: { [Op.like]: `%${cleanSearch}%` } },
          { '$qr_code.unique_code$': { [Op.like]: `%${cleanSearch}%` } }
        ]
      };
    }

    // SIMPLIFIED COUNT QUERY - More reliable approach
    let totalCount;
    
    if (search) {
      // When searching, use findAll with attributes to count distinct records
      const results = await Redemption.findAll({
        include: includeClause,
        where: whereClause,
        attributes: ['id'], // Only get IDs
        raw: true
      });
      totalCount = results.length;
    } else {
      // When not searching, use simple count for better performance
      totalCount = await Redemption.count();
    }

    // Get paginated redemptions
    const redemptions = await Redemption.findAll({
      include: includeClause,
      where: whereClause,
      order: [['created_at', 'DESC']],
      limit: limit,
      offset: offset
    });

    const totalPages = Math.ceil(totalCount / limit);

    // Create pagination object
    const pagination = totalCount > 0 ? {
      current: page,
      total: totalPages,
      totalItems: totalCount,
      limit: limit
    } : null;

    // Helper function for pagination URLs
    const buildQueryString = (pageNum) => {
      const params = new URLSearchParams();
      params.set('page', pageNum.toString());
      if (search) params.set('search', search);
      if (limit !== 10) params.set('limit', limit.toString());
      return params.toString();
    };

    // Render the view with all data
    res.render('admin/redemptions', {
      title: 'Redemptions History',
      admin: req.admin,
      redemptions,
      pagination: pagination,
      search: search,
      baseUrl: '/admin/redemptions',
      buildQueryString: buildQueryString
    });

  } catch (error) {
    console.error('Redemptions error:', error);
    
    // Helper function for error case
    const buildQueryString = (pageNum) => {
      const params = new URLSearchParams();
      params.set('page', pageNum.toString());
      return params.toString();
    };

    res.render('admin/redemptions', {
      title: 'Redemptions History',
      admin: req.admin,
      redemptions: [],
      error: error.message,
      pagination: null,
      search: '',
      baseUrl: '/admin/redemptions',
      buildQueryString: buildQueryString
    });
  }
});

// New route for redemption details
router.get('/redemptions/:id', authenticateAdmin, async (req, res) => {
  try {
    const redemption = await Redemption.findOne({
      where: { id: req.params.id },
      include: [{
        model: QRCode,
        as: 'qr_code',
        attributes: ['unique_code', 'points', 'created_at', 'status']
      }]
    });

    if (!redemption) {
      return res.status(404).json({ error: 'Redemption not found' });
    }

    res.json(redemption);
  } catch (error) {
    console.error('Redemption details error:', error);
    res.status(500).json({ error: 'Failed to fetch redemption details' });
  }
});

// Simple settings page
router.get('/settings', authenticateAdmin, async (req, res) => {
  try {
    const pointsConfig = await PointsConfig.findOne({ 
      where: { is_active: true } 
    });

    res.render('admin/settings', {
      title: 'Settings',
      admin: req.admin,
      pointsConfig: pointsConfig || { point_value: 1.00 }
    });
  } catch (error) {
    res.render('admin/settings', {
      title: 'Settings',
      admin: req.admin,
      pointsConfig: { point_value: 1.00 },
      error: error.message
    });
  }
});

router.post('/qr-codes/generate-pdf', authenticateAdmin, generatePDF);
router.post('/qr-codes/export-csv', authenticateAdmin, exportCSV);

// Logout
router.get('/logout', (req, res) => {
  res.clearCookie('adminToken');
  res.redirect('/admin/login');
});

export default router;