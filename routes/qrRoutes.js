import express from 'express';
import { qrController } from '../controllers/qrController.js';

const router = express.Router();

// QR Code routes
router.post('/generate', qrController.generateQRCode);
router.post('/generate-bulk', qrController.generateBulkQRCodes);
router.get('/', qrController.getAllQRCodes);
router.get('/:id', qrController.getQRCodeById);
router.patch('/:id/points', qrController.updateQRPoints);
router.delete('/:id', qrController.deleteQRCode);

export default router;