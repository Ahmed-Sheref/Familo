import { Router } from 'express';
import { MemoryStore, rateLimit } from 'express-rate-limit';
import { changePassword, login, logout, register } from '../controllers/auth-controller.js';
import { authenticate } from '../middleware/auth.js';
import { billingRouter } from './billing-router.js';
import { legacyLessonsRouter } from './legacy-lessons-router.js';
import { lessonRegisterRouter } from './lesson-register-router.js';
import { reportsRouter } from './reports-router.js';
import { resourceRouter } from './resource-router.js';
import { scheduleRouter } from './schedule-router.js';
import { studentsRouter } from './students-router.js';
import { workspaceRouter } from './workspace-router.js';

export const router = Router();
export const registrationRateLimitStore = new MemoryStore();

const loginLimiter = rateLimit(
    {
        windowMs: 15 * 60 * 1000,
        limit: 20,
        skipSuccessfulRequests: true,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message:
        {
            success: false,
            error: { code: 'RATE_LIMIT', message: 'محاولات كثيرة. حاول بعد 15 دقيقة' },
        },
    },
);

router.post('/auth/login', loginLimiter, login);

router.post(
    '/auth/register',
    rateLimit(
        {
            windowMs: 60 * 60 * 1000,
            store: registrationRateLimitStore,
            limit: 10,
            standardHeaders: 'draft-8',
            legacyHeaders: false,
            message:
            {
                success: false,
                error: { code: 'RATE_LIMIT', message: 'محاولات كثيرة. حاول بعد قليل' },
            },
        },
    ),
    register,
);

router.use(authenticate);

router.get('/auth/me', (req, res) =>
{
    res.json({ success: true, data: req.user });
});

router.post('/auth/logout', logout);

router.post('/auth/change-password', loginLimiter, changePassword);
router.use(
    scheduleRouter,
    lessonRegisterRouter,
    billingRouter,
    reportsRouter,
    workspaceRouter,
    resourceRouter,
    studentsRouter,
    legacyLessonsRouter,
);
