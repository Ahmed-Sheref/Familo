import { z } from 'zod';
import { AttendanceCorrection } from '../models/attendance-correction.model.js';
import { Attendance } from '../models/attendance.model.js';
import { Enrollment } from '../models/enrollment.model.js';
import { Invoice } from '../models/invoice.model.js';
import { Session } from '../models/lesson-session.model.js';
import { Subscription } from '../models/subscription.model.js';
import { assert } from '../utils/errors.js';
import { transaction } from '../utils/transaction.js';
import { ledger } from './lesson-credits.service.js';
import { invoiceCycle, openCycle } from './lesson-register.service.js';
import { lockCalendar } from './schedule-conflicts.js';
import { audit, owned } from './workspace-access.js';

export const correctionInput = z.object(
    {
        status: z.enum(['present', 'absent']),
        reason: z.string().trim().min(3).max(500),
        expectedVersion: z.number().int().min(0),
        idempotencyKey: z.string().uuid(),
    },
).strict();

// Corrections preserve receipts. A paid cycle that loses an attendance owes a lesson,
// rather than generating a refund or charging for that lesson again.
export async function correctNotebookAttendance(
    owner: string,
    attendanceId: string,
    input: z.infer<typeof correctionInput>,
)
{
    return transaction(async session =>
    {
        await lockCalendar(owner, session);
        const previous = await AttendanceCorrection.findOne({ owner, idempotencyKey: input.idempotencyKey })
            .session(session);
        if (previous)
        {
            assert(
                String(previous.attendance) === attendanceId && previous.after === input.status
                    && previous.reason === input.reason && previous.expectedVersion === input.expectedVersion,
                'مفتاح التصحيح مستخدم لعملية أخرى',
                409,
            );
            return previous;
        }
        const row = await owned(Attendance, owner, attendanceId, session);
        const lesson = await owned(Session, owner, String(row.session), session);
        assert(
            lesson.notebook && lesson.status === 'completed',
            'يمكن تصحيح حضور الحصص المكتملة في الدفتر فقط',
            409,
        );
        assert(row.version === input.expectedVersion, 'الحضور تغير؛ حدّث الصفحة قبل التصحيح', 409);
        assert(row.status !== input.status, 'اختر حالة مختلفة للحضور');
        const enrollment = await owned(Enrollment, owner, String(row.enrollment), session);
        enrollment.revision++;
        await enrollment.save({ session });
        let root = lesson;
        const visited = new Set<string>();
        while (root.replaces)
        {
            assert(!visited.has(String(root._id)), 'سلسلة التعويض غير صالحة', 409);
            visited.add(String(root._id));
            root = await owned(Session, owner, String(root.replaces), session);
        }
        const ids = [root._id];
        for (let offset = 0; offset < ids.length; offset++)
        {
            assert(ids.length <= 1000, 'سلسلة التعويض طويلة جداً', 409);
            const children = await Session.find(
                { owner, replaces: ids[offset], status: { $ne: 'cancelled' } },
            ).session(session);
            ids.push(...children.map(s => s._id));
        }
        const chain = await Attendance.find({ owner, enrollment: row.enrollment, session: { $in: ids } })
            .session(session);
        const before = row.status;
        const affected = chain.find(a => String(a._id) === attendanceId)!;
        affected.status = input.status;
        const charged = chain.filter(a => a.deduct);
        assert(charged.length <= 1, 'سلسلة التعويض تحتاج مراجعة الحساب أولاً', 409);
        const candidate = chain.find(a => String(a.session) === String(root._id) && a.status === 'present')
            ?? chain.filter(a => a.status === 'present').sort((a, b) =>
                ids.findIndex(i => String(i) === String(a.session))
                - ids.findIndex(i => String(i) === String(b.session))
            )[0];
        const old = charged[0];
        const same = old && candidate && String(old._id) === String(candidate._id);
        let sub: any;
        if (old && !same)
        {
            sub = await owned(Subscription, owner, String(old.subscription), session);
            old.deduct = false;
            await ledger(
                owner,
                sub,
                1,
                'reversal',
                `correction:${input.idempotencyKey}:reverse`,
                input.reason,
                session,
                { attendance: old._id, session: old.session },
            );
        }
        if (candidate && !same)
        {
            if (!sub)
            {
                sub = await Subscription.findOne(
                    {
                        owner,
                        enrollment: enrollment._id,
                        postpaid: true,
                        quota: null,
                        startsAt: { $lte: lesson.startsAt },
                        endsAt: { $gte: lesson.startsAt },
                        status: 'active',
                    },
                ).session(session);
            }
            sub ??= await openCycle(owner, enrollment, lesson.startsAt, session, true);
            candidate.subscription = sub._id;
            candidate.deduct = true;
            await ledger(
                owner,
                sub,
                -1,
                'deduction',
                `correction:${input.idempotencyKey}:debit`,
                input.reason,
                session,
                { attendance: candidate._id, session: candidate.session },
            );
        }
        for (const item of chain)
        {
            if (item.isModified())
            {
                item.version++;
                await item.save({ session });
            }
        }
        if (sub && sub.quota !== null && (!old || !candidate))
        {
            const used = await Attendance.countDocuments({ owner, subscription: sub._id, deduct: true })
                .session(session);
            sub.cycleClosed = used >= sub.quota;
            sub.revision++;
            sub.endsAt = sub.cycleClosed
                ? sub.endsAt.getFullYear() === 2099 ? new Date() : sub.endsAt
                : new Date('2099-12-31T23:59:59Z');
            await sub.save({ session });
            if (sub.cycleClosed)
            {
                await invoiceCycle(owner, sub, new Date(), session);
            }
            else
            {
                const invoice = await Invoice.findOne({ owner, subscription: sub._id }).session(session);
                if (invoice)
                {
                    if (invoice.paidAmount === 0)
                    {
                        Object.assign(invoice,
                        {
                            discount: invoice.originalAmount,
                            finalAmount: 0,
                            outstandingAmount: 0,
                            status: 'void',
                            collectionPaused: false,
                        });
                    }
                    else
                    {
                        invoice.collectionPaused = true;
                    }
                    await invoice.save({ session });
                }
            }
        }
        const [correction] = await AttendanceCorrection.create([
            {
                owner,
                attendance: attendanceId,
                before,
                after: input.status,
                reason: input.reason,
                expectedVersion: input.expectedVersion,
                idempotencyKey: input.idempotencyKey,
            },
        ], { session });
        await audit(owner, 'attendance.correct', 'Attendance', attendanceId, session,
        {
            before,
            after: input.status,
            reason: input.reason,
        });
        return correction;
    });
}
