import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import cookieParser from "cookie-parser";
import { testConnection } from "./config/database.js";

// Import routes
import qrRoutes from "./routes/qrRoutes.js";
import redemptionRoutes from "./routes/redemptionRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import adminViewRoutes from "./routes/adminViewRoutes.js";

// Load environment variables
dotenv.config();

const app = express();

// FIX 1: Set trust proxy for rate limiting
app.set('trust proxy', 1); // Add this line

// Rate limiting
const redeemQRLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: {
    success: false,
    error: 'Too many redemption attempts, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Configure Helmet with proper CSP for development
const helmetConfig = process.env.NODE_ENV === 'production' 
  ? {
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "https://cdn.jsdelivr.net"],
          styleSrc: ["'self'", "https://cdn.jsdelivr.net", "https://cdnjs.cloudflare.com", "'unsafe-inline'"],
          fontSrc: ["'self'", "https://cdnjs.cloudflare.com", "https://cdn.jsdelivr.net"],
          imgSrc: ["'self'", "data:", "https:"],
          connectSrc: ["'self'"],
        },
      },
    }
  : {
      contentSecurityPolicy: false
    };

app.use(helmet(helmetConfig));

// Middleware
app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    const allowedOrigins = [
      'https://terpz.myshopify.com',
      'https://terpz-dev.myshopify.com',
      'http://localhost:3000',
      'https://dev1.terpz.wadic.net',
      'https://qa.terpz.wadic.net'
    ];
    
    if (allowedOrigins.indexOf(origin) !== -1 || origin.endsWith('.myshopify.com')) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

// Handle preflight requests
app.options('*', cors());

app.use(morgan('combined'));
app.use('/api/redemptions/redeem-qr', redeemQRLimiter);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static('public'));

// Set EJS as template engine
app.set('view engine', 'ejs');
app.set('views', './views');

app.get("/", async (req, res) => {
  try {
    const token = req.cookies.adminToken || req.headers.authorization?.replace('Bearer ', '') || req.session.adminToken;
    
    if (token) {
      return res.redirect('/admin');
    } else {
      return res.redirect('/admin/login');
    }
  } catch (error) {
    return res.redirect('/admin/login');
  }
});

// API routes
app.use("/api/qr-codes", qrRoutes);
app.use("/api/redemptions", redemptionRoutes);
app.use("/api/admin", adminRoutes);

// Admin view routes
app.use("/admin", adminViewRoutes);

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err.stack);
  
  if (req.path.startsWith('/api')) {
    res.status(500).json({ 
      success: false,
      error: 'Something went wrong!',
      message: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error'
    });
  } else {
    res.status(500).render('error', { 
      title: 'Error',
      error: err.message 
    });
  }
});

// 404 handler
app.use('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    res.status(404).json({ 
      success: false,
      error: 'Route not found' 
    });
  } else {
    res.status(404).render('error', { 
      title: 'Page Not Found',
      error: 'The page you are looking for does not exist.' 
    });
  }
});

// Initialize and start server
const initializeApp = async () => {
  try {
    const dbConnected = await testConnection();
    if (!dbConnected) {
      throw new Error('Database connection failed');
    }

    const PORT = process.env.PORT || 3010;
    app.listen(PORT, () => {
      console.log('🚀 Terpz QR Rewards Server Started');
      // console.log(`📍 Port: ${PORT}`);
      // console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
    });

  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

initializeApp();