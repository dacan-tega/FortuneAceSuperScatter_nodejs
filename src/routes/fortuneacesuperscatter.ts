import { Router } from 'express';
import { FortuneAceSuperScatterController } from '../controllers/FortuneAceSuperScatterController';

const router = Router();
const fortuneAceSuperScatterController = new FortuneAceSuperScatterController();

/**
 * @route GET /api/fortuneacesuperscatter/game
 * @desc Get game information
 * @access Public
 */
router.get('/game', fortuneAceSuperScatterController.getGame);

/**
 * @route POST /api/fortuneacesuperscatter/v1
 * @desc Game action handler (session, spin, icons)
 * @access Public
 */
router.post('/v1', fortuneAceSuperScatterController.gameAction);

/**
 * @route GET /api/fortuneacesuperscatter/queue/stats
 * @desc Get queue statistics and status
 * @access Public
 */
router.get('/queue/stats', fortuneAceSuperScatterController.getQueueStats);

export default router;
