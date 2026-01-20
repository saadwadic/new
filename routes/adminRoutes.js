import express from 'express';
import { adminController } from '../controllers/adminController.js';

const router = express.Router();

// Admin routes
router.post('/login', adminController.login);
router.get('/points-config', adminController.getPointsConfig);
router.put('/points-config', adminController.updatePointsConfig);
router.get('/dashboard-stats', adminController.getDashboardStats);

export default router;