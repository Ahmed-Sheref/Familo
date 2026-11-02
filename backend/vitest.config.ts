import { defineConfig } from 'vitest/config';
export default defineConfig(
    {
        test:
        {
            include: ['tests/**/*.test.ts'],
            testTimeout: 30000,
            hookTimeout: 180000,
            fileParallelism: false,
            env:
            {
                NODE_ENV: 'test',
                JWT_SECRET: 'test-only-secret-never-use-in-production-123456789',
                FRONTEND_ORIGIN: 'http://localhost:5173',
                MONGOMS_DOWNLOAD_DIR: '../.cache/mongodb',
                MONGOMS_VERSION: '7.0.14',
            },
        },
    },
);
