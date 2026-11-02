import type { ClientSession } from 'mongoose';
import { Attendance } from '../models/attendance.model.js';
import { Subscription } from '../models/subscription.model.js';
import { subscriptionViews } from './lesson-credits.service.js';

/** A receipt captures progress at this save, so a retried request cannot show later totals. */
export async function lessonFeedback(owner: string, lesson: any, enrollments: any[], session: ClientSession)
{
    const rows = await Attendance.find({ owner, session: lesson._id }).populate('student', 'fullName')
        .session(session);
    const subscriptions = await Subscription.find(
        { owner, enrollment: { $in: enrollments.map(e => e._id) }, status: 'active', postpaid: true },
    ).sort({ startsAt: -1, _id: -1 }).session(session);
    const views = await subscriptionViews(owner, subscriptions, session);
    const cycles = new Map<string, any[]>();
    for (const sub of views)
    {
        const key = String(sub.enrollment);
        const list = cycles.get(key) ?? [];
        list.push(sub);
        cycles.set(key, list);
    }
    return (
        {
            lesson: String(lesson._id),
            startsAt: lesson.startsAt.toISOString(),
            subject: lesson.subject,
            kind: lesson.type,
            students: rows.map(row =>
            {
                const enrollment = enrollments.find(e => String(e._id) === String(row.enrollment));
                const available = cycles.get(String(row.enrollment)) ?? [];
                const sub = available.find(s => String(s._id) === String(row.subscription))
                    ?? [...available].reverse().find(s => !s.cycleClosed) ?? available[0];
                const quota = sub
                    ? sub.quota
                    : enrollment?.notebook?.mode === 'term'
                    ? null
                    : enrollment?.notebook?.quota ?? 0;
                return (
                    {
                        student: String(row.student._id),
                        name: row.student.fullName,
                        status: lesson.status === 'postponed' ? 'postponed' : row.status,
                        counted: row.deduct,
                        completed: sub?.consumedCredits ?? 0,
                        quota,
                        remaining: quota === null ? null : Math.max(0, sub?.remainingCredits ?? quota),
                        cycleClosed: sub?.cycleClosed ?? false,
                    }
                );
            }),
        }
    );
}
