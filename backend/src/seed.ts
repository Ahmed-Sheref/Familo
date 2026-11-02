import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { connectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { models } from './models/model-registry.js';
import { AppSettings } from './models/teacher-settings.model.js';
import { User } from './models/user.model.js';
if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD)
{
    throw new Error(
        'Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters) in your local .env before seeding.',
    );
}
if (Buffer.byteLength(env.ADMIN_PASSWORD, 'utf8') > 72)
{
    throw new Error('ADMIN_PASSWORD must be at most 72 UTF-8 bytes.');
}
try
{
    await connectDatabase();
    for (const model of Object.values(models))
    {
        await model.init();
    }
    let user = await User.findOne({ email: env.ADMIN_EMAIL.toLowerCase() });
    if (!user)
    {
        user = await User.create(
            {
                name: env.ADMIN_NAME,
                email: env.ADMIN_EMAIL,
                passwordHash: await bcrypt.hash(env.ADMIN_PASSWORD, 12),
                role: 'admin',
            },
        );
    }
    await AppSettings.updateOne(
        { owner: user._id },
        { $setOnInsert: { owner: user._id } },
        { upsert: true },
    );
    console.log(
        'Admin and settings are ready. Existing passwords and business records were preserved.',
    );
}
finally
{
    await mongoose.disconnect();
}
