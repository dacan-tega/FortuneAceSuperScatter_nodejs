import express from 'express';
import { FortuneAceSuperScatterController } from '../controllers/FortuneAceSuperScatterController';
import { authenticateToken } from '../middlewares/auth';

const router = express.Router();
const fortuneAceSuperScatterController = new FortuneAceSuperScatterController();

// Game launch endpoint for external operators
router.post('/launch', fortuneAceSuperScatterController.launchGame);

// Debug endpoint to check session data
router.get('/debug/session/:username', async (req, res): Promise<void> => {
  try {
    const { FortuneAceSuperScatterPlayer } = require('../db/models/FortuneAceSuperScatterPlayer');
    const user = await FortuneAceSuperScatterPlayer.findOne({ user_name: req.params.username });
    
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    
    res.json({
      username: user.user_name,
      currency: user.currency,
      current_rtp: user.current_rtp,
      session_data: user.session_data,
      last_login: user.last_login
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Validate token endpoint
router.post('/validate-token', fortuneAceSuperScatterController.validateToken);

// Get balance endpoint (with authentication)
router.get('/balance', authenticateToken, fortuneAceSuperScatterController.getBalance);

// Place bet endpoint (with authentication)
router.post('/bet', authenticateToken, fortuneAceSuperScatterController.placeBet);

// Pay win endpoint (with authentication)
router.post('/win', authenticateToken, fortuneAceSuperScatterController.payWin);

export default router;
