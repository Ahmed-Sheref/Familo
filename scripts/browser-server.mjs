// Isolated end-to-end test server. No real database or .env credentials are used.
import bcrypt from 'bcrypt';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
process.env.NODE_ENV = 'test';
const backupDirectory = await mkdtemp(path.join(tmpdir(), 'familo-browser-backups-'));
process.env.FAMILO_BACKUP_DIR = backupDirectory;
process.env.JWT_SECRET = randomBytes(48).toString('base64url');
process.env.FRONTEND_ORIGIN = 'http://localhost:5187';
const replica = await MongoMemoryReplSet.create(
    {
        binary: { version: '7.0.14', downloadDir: path.resolve('.cache/mongodb') },
        replSet: { count: 1, storageEngine: 'wiredTiger' },
    },
);
process.env.MONGODB_URI = replica.getUri('tutor-browser-test');
const { app, apiRateLimitStore } = await import('../backend/dist/app.js');
const { registrationRateLimitStore } = await import('../backend/dist/routes/api-router.js');
const { models, User, AppSettings } = await import('../backend/dist/models/model-registry.js');
await mongoose.connect(process.env.MONGODB_URI);
for (const model of Object.values(models))
{
    await model.init();
}
const user = await User.create(
    {
        name: 'أحمد المعلم',
        email: 'browser@example.test',
        passwordHash: await bcrypt.hash('browser-tests-only-password', 4),
        role: 'admin',
    },
);
await AppSettings.create({ owner: user._id });
const api = app.listen(4017, '127.0.0.1');
const vite = await createServer(
    {
        plugins: [
            {
                name: 'isolated-test-fixtures',
                configureServer(server)
                {
                    server.middlewares.use('/__test__/reset-rate-limits', (_req, res) =>
                    {
                        apiRateLimitStore.resetAll();
                        registrationRateLimitStore.resetAll();
                        res.statusCode = 204;
                        res.end();
                    });
                },
            },
        ],
        root: path.resolve('frontend'),
        configFile: path.resolve('frontend/vite.config.ts'),
        server:
        {
            host: '127.0.0.1',
            port: 5187,
            strictPort: true,
            proxy: { '/api': 'http://127.0.0.1:4017' },
        },
    },
);
await vite.listen();
console.log('Isolated browser test server ready at http://localhost:5187');
async function stop()
{
    await vite.close();
    await new Promise((resolve) => api.close(resolve));
    await mongoose.disconnect();
    await replica.stop();
    await rm(backupDirectory, { recursive: true, force: true });
    process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
