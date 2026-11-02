import dotenv from 'dotenv';
import { z } from 'zod';
dotenv.config({ path: ['.env', '../.env'] });
const schema = z.object(
    {
        NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
        PORT: z.coerce.number().int().min(1).default(4000),
        HOST: z.string().default('0.0.0.0'),
        MONGODB_URI: z
            .string()
            .default('mongodb://127.0.0.1:27017/tutor?replicaSet=rs0&directConnection=true'),
        JWT_SECRET: z.string().min(32, 'JWT_SECRET must contain at least 32 characters'),
        FRONTEND_ORIGIN: z.string().url().default('http://localhost:5173'),
        ADMIN_EMAIL: z.preprocess(value => value === '' ? undefined : value, z.string().email().optional()),
        ADMIN_PASSWORD: z.preprocess(value => value === '' ? undefined : value, z.string().min(8).optional()),
        ADMIN_NAME: z.string().default('المعلم'),
        TRUST_PROXY: z.enum(['0', '1']).default('0'),
    },
);
export const env = schema.parse(process.env);
