import { DateTime } from 'luxon';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { Attendance } from '../models/attendance.model.js';
import { Enrollment } from '../models/enrollment.model.js';
import { Group } from '../models/group.model.js';
import { Session } from '../models/lesson-session.model.js';
import { Student } from '../models/student.model.js';
import { assert } from '../utils/errors.js';
import { transaction } from '../utils/transaction.js';
import type { makeupSchema, sessionSchema } from '../validators/request-schemas.js';
import { ensureFreeTime, lockCalendar } from './schedule-conflicts.js';
import { audit, owned, settings } from './workspace-access.js';
export async function createSessions(owner: string, input: z.infer<typeof sessionSchema>)
{
    return transaction(async (session) =>
    {
        await lockCalendar(owner, session);
        const config = await settings(owner, session);
        let enrollments: any[];
        if (input.type === 'group')
        {
            const group = await owned(Group, owner, input.group!, session);
            assert(group.status === 'active', 'المجموعة غير نشطة');
            assert(!group.notebook, 'سجّل الحصة من دفتر المجموعة', 409);
            enrollments = await Enrollment.find({ owner, group: input.group, status: 'active' }).session(
                session,
            );
        }
        else
        {
            const enrollment = await owned(Enrollment, owner, input.enrollment!, session);
            assert(enrollment.status === 'active', 'تسجيل الطالب غير نشط');
            assert(!enrollment.notebook, 'سجّل الحصة من دفتر الطالب', 409);
            enrollments = [enrollment];
        }
        const active = await Student.find(
            { owner, _id: { $in: enrollments.map((e) => e.student) }, status: 'active' },
        ).session(session);
        const activeIds = new Set(active.map((s) => String(s._id)));
        enrollments = enrollments.filter((e) => activeIds.has(String(e.student)));
        assert(enrollments.length, 'لا يوجد طلاب نشطون لهذه الحصة');
        assert(
            new Set(enrollments.map((e) => String(e.student))).size === enrollments.length,
            'يوجد تسجيلان لنفس الطالب في المجموعة',
        );
        const recurrenceId = input.repeatWeeks > 1 ? randomUUID() : undefined;
        const result = [];
        for (let week = 0; week < input.repeatWeeks; week++)
        {
            const startsAt = DateTime.fromISO(input.startsAt)
                .setZone(config.timezone)
                .plus({ weeks: week })
                .toJSDate();
            const endsAt = DateTime.fromISO(input.endsAt)
                .setZone(config.timezone)
                .plus({ weeks: week })
                .toJSDate();
            await ensureFreeTime(owner, startsAt, endsAt, session);
            const { repeatWeeks: _r, enrollment: _e, group: _g, ...fields } = input;
            const [lesson] = await Session.create(
                [
                    {
                        ...fields,
                        owner,
                        startsAt,
                        endsAt,
                        recurrenceId,
                        trialChargeable: input.trialChargeable ?? config.trialChargeable,
                        ...(input.type === 'group'
                            ? { group: input.group }
                            : { student: enrollments[0].student, enrollment: input.enrollment }),
                    },
                ],
                { session },
            );
            await Attendance.create(
                enrollments.map((e) => (
                    { owner, session: lesson._id, student: e.student, enrollment: e._id }
                )),
                { session, ordered: true },
            );
            result.push(lesson);
        }
        await audit(owner, 'session.create', 'Session', result[0]!._id, session, { count: result.length });
        return result;
    });
}
export async function createMakeup(owner: string, input: z.infer<typeof makeupSchema>)
{
    return transaction(async (session) =>
    {
        await lockCalendar(owner, session);
        const original = await Attendance.findOneAndUpdate(
            { owner, _id: input.attendance },
            { $inc: { __v: 1 } },
            { new: true, session },
        );
        assert(original, 'سجل الحضور غير موجود', 404);
        assert(['absent', 'excused'].includes(original.status), 'التعويض متاح للغياب أو الغياب بعذر');
        const originalSession = await owned(Session, owner, String(original.session), session);
        assert(!originalSession.notebook, 'سجّل التعويض من الدفتر', 409);
        assert(!originalSession.makeupOf, 'لا يمكن تعويض حصة تعويضية');
        assert(originalSession.status === 'completed', 'الحصة الأصلية يجب أن تكون مكتملة');
        assert(
            !(await Session.exists({ owner, makeupOf: original._id, status: { $ne: 'cancelled' } }).session(
                session,
            )),
            'يوجد تعويض نشط أو مكتمل لهذه الحصة',
            409,
        );
        assert(new Date(input.startsAt) > originalSession.startsAt, 'حدد موعداً بعد الحصة الأصلية');
        await ensureFreeTime(owner, new Date(input.startsAt), new Date(input.endsAt), session);
        const [lesson] = await Session.create(
            [
                {
                    owner,
                    title: `تعويض: ${originalSession.title}`,
                    type: 'individual',
                    student: original.student,
                    enrollment: original.enrollment,
                    subject: originalSession.subject,
                    startsAt: input.startsAt,
                    endsAt: input.endsAt,
                    notes: input.notes,
                    makeupOf: original._id,
                },
            ],
            { session },
        );
        await Attendance.create(
            [{ owner, session: lesson._id, student: original.student, enrollment: original.enrollment }],
            { session },
        );
        await audit(owner, 'makeup.create', 'Session', lesson._id, session);
        return lesson;
    });
}
