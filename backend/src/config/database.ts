import mongoose from 'mongoose';
import { env } from './env.js';
export async function connectDatabase()
{
    await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
    if (!hello.setName && hello.msg !== 'isdbgrid')
    {
        throw new Error(
            'MongoDB replica set required for transactional credit and payment operations. See README.',
        );
    }
}
