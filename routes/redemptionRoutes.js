import express from 'express';
import { redemptionController } from '../controllers/redemptionController.js';

const router = express.Router();

// Redemption routes
router.get('/', redemptionController.getAllRedemptions);
router.post('/validate', redemptionController.validateQRCode);
router.post('/process', redemptionController.processRedemption);
router.post('/redeem-qr', redemptionController.validateAndRedeemQR);

export default router;