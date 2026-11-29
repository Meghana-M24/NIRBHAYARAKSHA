import { Router } from 'express';

import { postAssistantMessage } from './ai.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireJsonObjectBody } from '../middleware/validate.middleware.js';

const router = Router();

router.use(requireAuth);

router.post('/assistant', requireJsonObjectBody, postAssistantMessage);

export default router;
