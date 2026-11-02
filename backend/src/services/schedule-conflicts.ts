import type { ClientSession } from 'mongoose';
import { Session } from '../models/lesson-session.model.js';
import { User } from '../models/user.model.js';
import { assert } from '../utils/errors.js';

export async function lockCalendar(owner: string, session: ClientSession)
{
    await User.updateOne({ _id: owner }, { $inc: { __v: 1 } }, { session });
}
export async function ensureFreeTime(
    owner: string,
    startsAt: Date,
    endsAt: Date,
    session: ClientSession,
    exclude: string[] = [],
)
{
    assert(
        !await Session.exists(
            {
                owner,
                _id: { $nin: exclude },
                status: { $in: ['scheduled', 'completed'] },
                startsAt: { $lt: endsAt },
                endsAt: { $gt: startsAt },
            },
        ).session(session),
        'يوجد تعارض في المواعيد. غيّر الموعد المتداخل ثم احفظ مرة أخرى.',
        409,
    );
}
