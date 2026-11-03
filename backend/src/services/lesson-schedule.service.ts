import { DateTime } from 'luxon';
import { z } from 'zod';
import { Attendance } from '../models/attendance.model.js';
import { Enrollment } from '../models/enrollment.model.js';
import { Group } from '../models/group.model.js';
import { Session } from '../models/lesson-session.model.js';
import { assert } from '../utils/errors.js';
import { transaction } from '../utils/transaction.js';
import { lessonSubjects, subjectsFor } from '../validators/lesson-content.js';
import { id } from '../validators/request-schemas.js';
import { ensureFreeTime, lockCalendar } from './schedule-conflicts.js';
import { audit, owned, settings } from './workspace-access.js';

export const scheduleInput = z.object(
    {
        kind: z.enum(['group', 'individual']),
        book: id,
        startsAt: z.string().datetime({ offset: true }),
        duration: z.number().int().min(15).max(480).default(60),
        subjects: lessonSubjects.optional(),
        repeatWeeks: z.number().int().min(1).max(26).default(1),
        requestKey: z.string().uuid(),
        replaces: id.optional(),
    },
).strict();
export const scheduleEdit = scheduleInput.omit({ repeatWeeks: true, requestKey: true, replaces: true })
    .extend(
        {
            scope: z.enum(['single', 'following']).default('single'),
            expectedRevision: z.number().int().min(0),
            notes: z.string().trim().max(5000).default(''),
        },
    ).strict();

export async function editScheduledLesson(
    owner: string,
    lessonId: string,
    input: z.infer<typeof scheduleEdit>,
)
{
    return transaction(async session =>
    {
        await lockCalendar(owner, session);
        const lesson = await owned(Session, owner, lessonId, session);
        assert(
            lesson.notebook && lesson.status === 'scheduled',
            'يمكن تعديل المواعيد التي لم يُسجّل حضورها فقط',
            409,
        );
        assert(lesson.revision === input.expectedRevision, 'الموعد اتغير؛ حدّث الجدول قبل التعديل', 409);
        const book = await owned(input.kind === 'group' ? Group : Enrollment, owner, input.book, session);
        assert(
            !lesson.replaces
                || (lesson.type === input.kind
                    && String(lesson.type === 'group' ? lesson.group : lesson.enrollment) === input.book),
            'التعويض يجب أن يظل في دفتره الأصلي',
            409,
        );
        assert(book.status === 'active' && book.notebook, 'افتح الدفتر وحدد نظام الدفع أولاً', 409);
        assert(input.kind === 'group' || !book.group, 'اختر دفتر الطالب الفردي');
        const updatedSubjects = subjectsFor(
            book,
            input.subjects
                ?? (String(input.kind === 'group' ? lesson.group : lesson.enrollment) === input.book
                    ? lesson.subjects
                    : undefined),
        );
        book.revision++;
        await book.save({ session });
        const config = await settings(owner, session);
        const original = DateTime.fromJSDate(lesson.startsAt).setZone(config.timezone);
        const next = DateTime.fromISO(input.startsAt).setZone(config.timezone);
        const slot = (item: any) => Number(String(item.requestKey).match(/:(\d+)$/)?.[1]);
        const selectedSlot = slot(lesson);
        const remaining = input.scope === 'following' && lesson.recurrenceId
            ? await Session.find(
                { owner, notebook: true, recurrenceId: lesson.recurrenceId, status: 'scheduled' },
            ).sort({ startsAt: 1 }).session(session)
            : [lesson];
        const lessons = remaining.filter(item =>
            Number.isFinite(selectedSlot) && Number.isFinite(slot(item))
                ? slot(item) >= selectedSlot
                : item.startsAt >= lesson.startsAt
        );
        const excluded = lessons.map(item => String(item._id));
        const proposals: { start: Date; end: Date; }[] = [];
        for (const item of lessons)
        {
            const dayOffset = Number.isFinite(selectedSlot) && Number.isFinite(slot(item))
                ? (slot(item) - selectedSlot) * 7
                : DateTime.fromJSDate(item.startsAt).setZone(config.timezone).startOf('day').diff(
                    original.startOf('day'),
                    'days',
                ).days;
            const start = next.plus({ days: Math.round(dayOffset) });
            const end = start.plus({ minutes: input.duration });
            await ensureFreeTime(owner, start.toJSDate(), end.toJSDate(), session, excluded);
            assert(
                !proposals.some(p => p.start < end.toJSDate() && p.end > start.toJSDate()),
                'يوجد تعارض في المواعيد. غيّر الموعد المتداخل ثم احفظ مرة أخرى.',
                409,
            );
            proposals.push({ start: start.toJSDate(), end: end.toJSDate() });
            Object.assign(item,
            {
                type: input.kind,
                group: input.kind === 'group' ? book._id : undefined,
                enrollment: input.kind === 'individual' ? book._id : undefined,
                student: input.kind === 'individual' ? book.student : undefined,
                title: input.kind === 'group' ? book.name : book.subject || 'حصة فردية',
                subject: updatedSubjects.join('، '),
                subjects: updatedSubjects,
                startsAt: start.toJSDate(),
                endsAt: start.plus({ minutes: input.duration }).toJSDate(),
                notes: input.notes,
                revision: item.revision + 1,
            });
            await item.save({ session });
        }
        await audit(owner, 'notebook.reschedule', 'Session', lessonId, session,
        {
            scope: input.scope,
            count: lessons.length,
            startsAt: input.startsAt,
            duration: input.duration,
        });
        return lessons;
    });
}
export async function scheduleNotebook(owner: string, input: z.infer<typeof scheduleInput>)
{
    return transaction(async session =>
    {
        await lockCalendar(owner, session);
        const book = await owned(input.kind === 'group' ? Group : Enrollment, owner, input.book, session);
        assert(book.status === 'active' && book.notebook, 'افتح الدفتر وحدد نظام الدفع أولاً', 409);
        assert(input.kind === 'group' || !book.group, 'اختر دفتر الطالب الفردي');
        if (input.replaces)
        {
            const original = await owned(Session, owner, input.replaces, session);
            assert(
                original.notebook && ['postponed', 'completed'].includes(original.status)
                    && String(input.kind === 'group' ? original.group : original.enrollment) === input.book,
                'اختر حصة أصلية من نفس الدفتر',
            );
            assert(
                input.repeatWeeks === 1 && new Date(input.startsAt) > original.startsAt,
                'التعويض موعد واحد بعد الحصة الأصلية',
            );
            assert(
                !await Session.exists(
                    {
                        owner,
                        replaces: original._id,
                        status: { $in: ['scheduled', 'completed'] },
                        recurrenceId: { $ne: input.requestKey },
                    },
                ).session(session),
                'يوجد تعويض مسجل لهذه الحصة',
                409,
            );
        }
        book.revision++;
        await book.save({ session });
        const previous = await Session.find({ owner, recurrenceId: input.requestKey }).sort({ startsAt: 1 })
            .session(session);
        if (previous.length)
        {
            const first = previous[0];
            assert(
                previous.length === input.repeatWeeks && first.type === input.kind
                    && String(input.kind === 'group' ? first.group : first.enrollment) === input.book
                    && first.startsAt.getTime() === new Date(input.startsAt).getTime()
                    && first.endsAt.getTime() - first.startsAt.getTime() === input.duration * 60000
                    && (!input.subjects || JSON.stringify(first.subjects) === JSON.stringify(input.subjects)),
                'مفتاح الحفظ مستخدم لجدول مختلف',
                409,
            );
            return previous;
        }
        const config = await settings(owner, session);
        const lessons = [];
        for (let week = 0; week < input.repeatWeeks; week++)
        {
            const start = DateTime.fromISO(input.startsAt).setZone(config.timezone).plus({ weeks: week });
            await ensureFreeTime(
                owner,
                start.toJSDate(),
                start.plus({ minutes: input.duration }).toJSDate(),
                session,
            );
            const [lesson] = await Session.create([
                {
                    owner,
                    title: input.kind === 'group' ? book.name : book.subject || 'حصة فردية',
                    type: input.kind,
                    group: input.kind === 'group' ? book._id : undefined,
                    enrollment: input.kind === 'individual' ? book._id : undefined,
                    student: input.kind === 'individual' ? book.student : undefined,
                    subject: subjectsFor(book, input.subjects).join('، '),
                    subjects: subjectsFor(book, input.subjects),
                    startsAt: start.toJSDate(),
                    endsAt: start.plus({ minutes: input.duration }).toJSDate(),
                    notebook: true,
                    replaces: input.replaces,
                    status: 'scheduled',
                    requestKey: `${input.requestKey}:${week}`,
                    recurrenceId: input.requestKey,
                },
            ], { session });
            lessons.push(lesson);
        }
        await audit(owner, 'notebook.schedule', 'Session', lessons[0]._id, session,
        {
            count: lessons.length,
        });
        return lessons;
    });
}
export const scheduleAction = z.object(
    {
        status: z.enum(['postponed', 'cancelled']),
        scope: z.enum(['single', 'following']).default('single'),
        expectedRevision: z.number().int().min(0),
        reason: z.string().trim().max(500).default(''),
        rescheduledAt: z.string().datetime({ offset: true }).optional(),
    },
).strict();
export async function changeScheduledStatus(
    owner: string,
    lessonId: string,
    input: z.infer<typeof scheduleAction>,
)
{
    return transaction(async session =>
    {
        await lockCalendar(owner, session);
        const lesson = await owned(Session, owner, lessonId, session);
        assert(
            lesson.notebook && lesson.status === 'scheduled' && lesson.revision === input.expectedRevision,
            'الموعد تغير؛ حدّث الجدول',
            409,
        );
        const lessons = input.scope === 'following' && lesson.recurrenceId
            ? await Session.find(
                {
                    owner,
                    recurrenceId: lesson.recurrenceId,
                    status: 'scheduled',
                    startsAt: { $gte: lesson.startsAt },
                },
            ).session(session)
            : [lesson];
        assert(input.status === 'postponed' || !input.rescheduledAt, 'الموعد البديل متاح مع التأجيل فقط');
        if (input.rescheduledAt)
        {
            assert(new Date(input.rescheduledAt) > lesson.startsAt, 'اختر موعدًا بعد الحصة الأصلية');
        }
        const config = await settings(owner, session);
        const originalDay = DateTime.fromJSDate(lesson.startsAt).setZone(config.timezone).startOf('day');
        const replacementSeries = `postponed:${lessonId}:${input.expectedRevision}`;
        const excluded = lessons.map(item => String(item._id));
        for (const item of lessons)
        {
            item.status = input.status;
            item.notes = input.reason;
            item.revision++;
            await item.save({ session });
            if (input.rescheduledAt)
            {
                const offset =
                    DateTime.fromJSDate(item.startsAt).setZone(config.timezone).startOf('day').diff(
                        originalDay,
                        'days',
                    ).days;
                const start = DateTime.fromISO(input.rescheduledAt).setZone(config.timezone).plus(
                    { days: Math.round(offset) },
                );
                const end = start.plus({ milliseconds: item.endsAt.getTime() - item.startsAt.getTime() });
                await ensureFreeTime(owner, start.toJSDate(), end.toJSDate(), session, excluded);
                const slot = String(item.requestKey).match(/:(\d+)$/)?.[1] ?? String(lessons.indexOf(item));
                await Session.create([
                    {
                        owner,
                        title: item.title,
                        type: item.type,
                        group: item.group,
                        enrollment: item.enrollment,
                        student: item.student,
                        subject: item.subject,
                        subjects: item.subjects,
                        startsAt: start.toJSDate(),
                        endsAt: end.toJSDate(),
                        notebook: true,
                        replaces: item._id,
                        status: 'scheduled',
                        recurrenceId: replacementSeries,
                        requestKey: `${replacementSeries}:${slot}`,
                    },
                ], { session });
            }
            const members = await Enrollment.find(
                {
                    owner,
                    status: 'active',
                    ...(item.type === 'group' ? { group: item.group } : { _id: item.enrollment }),
                },
            ).session(session);
            for (const member of members)
            {
                await Attendance.updateOne({ owner, session: item._id, student: member.student },
                {
                    $setOnInsert:
                    {
                        owner,
                        session: item._id,
                        student: member.student,
                        enrollment: member._id,
                        status: 'pending',
                        deduct: false,
                    },
                }, { upsert: true, session });
            }
        }
        await audit(owner, `schedule.${input.status}`, 'Session', lessonId, session,
        {
            reason: input.reason,
            scope: input.scope,
            count: lessons.length,
            rescheduledAt: input.rescheduledAt,
        });
        return lessons;
    });
}
export async function scheduleDay(owner: string, day: string, view: 'day' | 'week' | 'month' = 'day')
{
    const config = await settings(owner);
    const start = DateTime.fromISO(day, { zone: config.timezone });
    assert(start.isValid, 'التاريخ غير صالح');
    // Saturday is the first day in the teacher's weekly calendar.
    const from = view === 'week'
        ? start.startOf('day').minus({ days: (start.weekday + 1) % 7 })
        : start.startOf(view);
    const to = view === 'week' ? from.plus({ days: 6 }).endOf('day') : start.endOf(view);
    const lessons = await Session.find({ owner, startsAt: { $gte: from.toJSDate(), $lte: to.toJSDate() } })
        .populate('group', 'name').populate('student', 'fullName').sort({ startsAt: 1 }).lean();
    const replacements = await Session.find(
        { owner, replaces: { $in: lessons.map(s => s._id) }, status: { $in: ['scheduled', 'completed'] } },
    ).select('replaces startsAt status').lean();
    return lessons.map(lesson => (
        { ...lesson, replacement: replacements.find(s => String(s.replaces) === String(lesson._id)) }
    ));
}
