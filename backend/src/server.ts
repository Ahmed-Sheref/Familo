import mongoose from 'mongoose';
import { app } from './app.js';
import { connectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { models } from './models/model-registry.js';
import { startAutomaticBackups } from './services/workspace-backups.service.js';
await connectDatabase();
for (const model of Object.values(models))
{
    await model.init();
}
const server = app.listen(env.PORT, env.HOST, () => console.log(`FAMILO API listening on port ${env.PORT}`));
startAutomaticBackups();
async function shutdown()
{
    server.close(async () =>
    {
        await mongoose.disconnect();
        process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
