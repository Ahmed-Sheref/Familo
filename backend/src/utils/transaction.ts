import mongoose, { type ClientSession } from 'mongoose';
export async function transaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T>
{
    const session = await mongoose.startSession();
    try
    {
        return (await session.withTransaction(() => work(session)))!;
    }
    finally
    {
        await session.endSession();
    }
}
