import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { MemoryStore, rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { protectOrigin } from './middleware/auth.js';
import { errorHandler } from './middleware/errors.js';
import { router } from './routes/api-router.js';
import { isAllowedFrontendOrigin } from './utils/origin.js';
export const app = express();
export const apiRateLimitStore = new MemoryStore();
app.disable('x-powered-by');
if (env.TRUST_PROXY === '1')
{
    app.set('trust proxy', 1);
}
app.use(helmet());
app.use(
    cors(
        {
            origin: (origin, callback) => callback(null, !origin || isAllowedFrontendOrigin(origin)),
            credentials: true,
            exposedHeaders: ['Content-Disposition'],
        },
    ),
);
app.use('/api/backups/preview', express.json({ limit: '20mb' }));
app.use('/api/backups/restore', express.json({ limit: '20mb' }));
app.use(express.json({ limit: '128kb' }));
app.use(cookieParser());
app.get('/api/health', (_req, res) =>
{
    const connected = mongoose.connection.readyState === 1;
    res
        .status(connected ? 200 : 503)
        .json({ success: connected, data: { status: connected ? 'ok' : 'unavailable' } });
});
app.use(
    '/api',
    rateLimit(
        {
            store: apiRateLimitStore,
            windowMs: 60000,
            limit: 500,
            standardHeaders: 'draft-8',
            legacyHeaders: false,
            message: { success: false, error: { code: 'RATE_LIMIT', message: 'طلبات كثيرة، حاول بعد قليل' } },
        },
    ),
    protectOrigin,
    router,
);
app.use((_req, res) =>
{
    res
        .status(404)
        .json({ success: false, error: { code: 'NOT_FOUND', message: 'المسار غير موجود' } });
});
app.use(errorHandler);
