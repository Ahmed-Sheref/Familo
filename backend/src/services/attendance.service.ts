import type { ClientSession } from 'mongoose';
import { Attendance } from '../models/attendance.model.js';
import { Enrollment } from '../models/enrollment.model.js';
import { CreditTransaction } from '../models/lesson-credit-transaction.model.js';
import { Session } from '../models/lesson-session.model.js';
import { Subscription } from '../models/subscription.model.js';
import { assert } from '../utils/errors.js';
import { transaction } from '../utils/transaction.js';
import type { AttendanceInput } from '../validators/request-schemas.js';
import { creditBalance, ledger, lockSubscription } from './lesson-credits.service.js';
import { ensureFreeTime, lockCalendar } from './schedule-conflicts.js';
import { audit, owned } from './workspace-access.js';
async function applyAttendance(
    owner: string,
    attendance: any,
    lesson: any,
    input: AttendanceInput,
    session: ClientSession,
    reconcile = true,
)
{
    const changed = attendance.status !== input.status
        || attendance.deductOverride !== input.deduct
        || (attendance.notes ?? '') !== input.notes
        || attendance.overrideInsufficient !== input.overrideInsufficient;
    if (!changed)
    {
        return attendance;
    }
    assert(
        attendance.version === input.expectedVersion,
        'تم تعديل السجل. حدّث الصفحة قبل الحفظ',
        409,
        'STALE_ATTENDANCE',
    );
    let deduct = input.deduct ?? ['present', 'late'].includes(input.status);
    if (lesson.trial && !lesson.trialChargeable && input.deduct === null)
    {
        deduct = false;
    }
    if (lesson.makeupOf && input.deduct === null)
    {
        const original = await owned(Attendance, owner, String(lesson.makeupOf), session);
        deduct = ['present', 'late'].includes(input.status) && !original.deduct;
    }
    if (lesson.status === 'cancelled')
    {
        deduct = false;
    }
    // A correction reverses the exact original debit, preserving the immutable ledger.
    if (attendance.deduct && attendance.subscription)
    {
        const oldSub = await lockSubscription(owner, String(attendance.subscription), session);
        const debit = await CreditTransaction.findOne(
            { owner, attendance: attendance._id, type: 'deduction' },
        )
            .sort({ createdAt: -1, _id: -1 })
            .session(session);
        await ledger(
            owner,
            oldSub,
            1,
            'reversal',
            `attendance:${attendance._id}:v${attendance.version + 1}:refund`,
            'تصحيح الحضور: رد خصم الحصة',
            session,
            { attendance: attendance._id, session: lesson._id, reversalOf: debit?._id },
        );
    }
    let subscription: any = attendance.subscription
        ? await owned(Subscription, owner, String(attendance.subscription), session)
        : null;
    if (deduct)
    {
        // For an already charged absence, its makeup is free even if the period expired.
        // Otherwise use a subscription valid at the makeup's actual date.
        if (
            !subscription
            || subscription.startsAt > lesson.startsAt
            || subscription.endsAt < lesson.startsAt
            || subscription.status !== 'active'
        )
        {
            subscription = await Subscription.findOne(
                {
                    owner,
                    enrollment: attendance.enrollment,
                    status: 'active',
                    startsAt: { $lte: lesson.startsAt },
                    endsAt: { $gte: lesson.startsAt },
                },
            ).session(session);
        }
        assert(
            subscription,
            'لا يوجد اشتراك صالح بتاريخ الحصة. أنشئ اشتراكاً أولاً',
            409,
            'NO_VALID_SUBSCRIPTION',
        );
        subscription = await lockSubscription(owner, String(subscription._id), session);
        const balance = await creditBalance(String(subscription._id), session);
        assert(
            subscription.quota === null || balance > 0 || input.overrideInsufficient,
            'رصيد الحصص غير كافٍ. أكد التجاوز صراحةً',
            409,
            'INSUFFICIENT_CREDITS',
        );
        await ledger(
            owner,
            subscription,
            -1,
            'deduction',
            `attendance:${attendance._id}:v${attendance.version + 1}:debit`,
            'خصم حصة بناءً على قرار الحضور',
            session,
            { attendance: attendance._id, session: lesson._id },
        );
    }
    else if (!subscription)
    {
        subscription = await Subscription.findOne(
            {
                owner,
                enrollment: attendance.enrollment,
                status: 'active',
                startsAt: { $lte: lesson.startsAt },
                endsAt: { $gte: lesson.startsAt },
            },
        ).session(session);
    }
    Object.assign(attendance,
    {
        status: input.status,
        deductOverride: input.deduct,
        deduct,
        notes: input.notes,
        overrideInsufficient: input.overrideInsufficient,
        subscription: subscription?._id,
        version: attendance.version + 1,
    });
    await attendance.save({ session });
    await audit(owner, 'attendance.record', 'Attendance', attendance._id, session,
    {
        status: input.status,
        deduct,
        overrideInsufficient: input.overrideInsufficient,
    });
    if (reconcile)
    {
        const makeup = await Session.findOne(
            { owner, makeupOf: attendance._id, status: { $ne: 'cancelled' } },
        ).session(session);
        if (makeup)
        {
            assert(
                ['absent', 'excused'].includes(input.status),
                'ألغِ حصة التعويض قبل تحويل الغياب إلى حضور',
                409,
            );
            const dependent = await Attendance.findOne({ owner, session: makeup._id }).session(session);
            if (
                makeup.status === 'completed'
                && dependent
                && dependent.status !== 'pending'
                && dependent.deductOverride === null
                && dependent.deduct !== !attendance.deduct
                && ['present', 'late'].includes(dependent.status)
            )
            {
                // Trigger reconciliation even if its status and notes did not change.
                const desired = !attendance.deduct;
                await applyAttendance(
                    owner,
                    dependent,
                    makeup,
                    {
                        expectedVersion: dependent.version,
                        status: dependent.status,
                        deduct: desired,
                        notes: dependent.notes ?? '',
                        overrideInsufficient: input.overrideInsufficient,
                    },
                    session,
                    false,
                );
                dependent.deductOverride = null;
                await dependent.save({ session });
            }
        }
    }
    return attendance;
}
export async function recordAttendance(owner: string, id: string, input: AttendanceInput)
{
    return transaction(async (session) =>
    {
        const attendance = await owned(Attendance, owner, id, session);
        // Every attendance and cancellation operation locks the session first.
        const lesson = await Session.findOneAndUpdate(
            { owner, _id: attendance.session },
            { $inc: { revision: 1 } },
            { new: true, session },
        );
        assert(lesson?.status === 'completed', 'أكمل الحصة أولاً قبل تسجيل الحضور');
        assert(!lesson.notebook, 'هذه الحصة مسجلة في الدفتر؛ افتح الدفتر لعرضها', 409);
        // Serializes subscription selection against concurrent renewals.
        await Enrollment.updateOne(
            { owner, _id: attendance.enrollment },
            { $inc: { revision: 1 } },
            { session },
        );
        return applyAttendance(owner, attendance, lesson, input, session);
    });
}
export async function updateSession(
    owner: string,
    id: string,
    input: { status?: string; title?: string; startsAt?: string; endsAt?: string; notes?: string; },
)
{
    return transaction(async (session) =>
    {
        await lockCalendar(owner, session);
        const lesson = await Session.findOneAndUpdate(
            { owner, _id: id },
            { $inc: { revision: 1 } },
            { new: true, session },
        );
        assert(lesson, 'الحصة غير موجودة', 404);
        assert(!lesson.notebook, 'هذه الحصة مسجلة في الدفتر؛ افتح الدفتر لعرضها', 409);
        assert(lesson.status !== 'cancelled', 'الحصة ملغاة؛ أنشئ موعداً جديداً');
        if (input.startsAt || input.endsAt)
        {
            assert(lesson.status === 'scheduled', 'يمكن تغيير موعد الحصص المجدولة فقط');
            const start = new Date(input.startsAt ?? lesson.startsAt);
            const end = new Date(input.endsAt ?? lesson.endsAt);
            assert(end > start && end.getTime() - start.getTime() <= 86400000, 'وقت الحصة غير صالح');
            await ensureFreeTime(owner, start, end, session, [id]);
        }
        if (input.status === 'cancelled')
        {
            const records = await Attendance.find({ owner, session: id, status: { $ne: 'pending' } }).session(
                session,
            );
            lesson.status = 'cancelled';
            for (const a of records)
            {
                await applyAttendance(
                    owner,
                    a,
                    lesson,
                    {
                        expectedVersion: a.version,
                        status: a.status,
                        deduct: false,
                        notes: `${a.notes ?? ''}\nإلغاء الحصة`,
                        overrideInsufficient: false,
                    },
                    session,
                );
            }
            // Pending makeup appointments for a cancelled original are cancelled too.
            const ids = await Attendance.find({ owner, session: id }).distinct('_id').session(session);
            await Session.updateMany(
                { owner, makeupOf: { $in: ids }, status: 'scheduled' },
                { $set: { status: 'cancelled' } },
                { session },
            );
        }
        if (input.status === 'scheduled')
        {
            assert(lesson.status === 'scheduled', 'لا يمكن إعادة حصة مكتملة إلى مجدولة');
        }
        Object.assign(lesson, input);
        await lesson.save({ session });
        await audit(owner, 'session.update', 'Session', lesson._id, session, input);
        return lesson;
    });
}
