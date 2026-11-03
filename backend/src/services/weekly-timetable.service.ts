import { DateTime } from 'luxon';
import { z } from 'zod';
import { Enrollment } from '../models/enrollment.model.js';
import { Group } from '../models/group.model.js';
import { Session } from '../models/lesson-session.model.js';
import { assert } from '../utils/errors.js';
import { transaction } from '../utils/transaction.js';
import { lessonSubjects, subjectsFor } from '../validators/lesson-content.js';
import { id } from '../validators/request-schemas.js';
import { ensureFreeTime, lockCalendar } from './schedule-conflicts.js';
import { audit, owned, settings } from './workspace-access.js';

export const weeklyPlan = z.object(
    {
        startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        weeks: z.number().int().min(1).max(26),
        requestKey: z.string().uuid(),
        slots: z.array(
            z.object(
                {
                    kind: z.enum(['group', 'individual']),
                    book: id,
                    weekday: z.number().int().min(0).max(6),
                    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
                    duration: z.number().int().min(15).max(240),
                    subjects: lessonSubjects.optional(),
                },
            ).strict(),
        ).min(1).max(42),
    },
).strict().refine(v => v.slots.length * v.weeks <= 520, 'قلل عدد أسابيع التكرار أو عدد المواعيد');

export async function saveWeeklyPlan(owner: string, input: z.infer<typeof weeklyPlan>)
{
    return transaction(async session =>
    {
        // Serialize batch retries and conflict checks across all notebooks for this teacher.
        await lockCalendar(owner, session);
        const previous = await Session.find({ owner, scheduleBatch: input.requestKey }).session(session);
        const payload = JSON.stringify(input);
        if (previous.length)
        {
            assert(previous[0].scheduleBatchPayload === payload, 'مفتاح الحفظ مستخدم لجدول مختلف', 409);
            return previous;
        }
        const config = await settings(owner, session);
        const from = DateTime.fromISO(input.startsOn, { zone: config.timezone }).startOf('day');
        assert(from.isValid, 'التاريخ غير صالح');
        const week = from.minus({ days: (from.weekday + 1) % 7 });
        const books = new Map<string, any>();
        for (const slot of [...input.slots].sort((a, b) => a.book.localeCompare(b.book)))
        {
            if (books.has(`${slot.kind}:${slot.book}`))
            {
                continue;
            }
            const book = await owned(slot.kind === 'group' ? Group : Enrollment, owner, slot.book, session);
            assert(
                book.status === 'active' && book.notebook && (slot.kind === 'group' || !book.group),
                'افتح الدفتر وحدد نظام الدفع أولاً',
                409,
            );
            book.revision++;
            await book.save({ session });
            books.set(`${slot.kind}:${slot.book}`, book);
        }
        const created = [];
        for (const [index, slot] of input.slots.entries())
        {
            const book = books.get(`${slot.kind}:${slot.book}`);
            const [hour, minute] = slot.time.split(':').map(Number);
            let first = week.plus({ days: slot.weekday }).set({ hour, minute });
            if (first < from)
            {
                first = first.plus({ weeks: 1 });
            }
            assert(first.hour === hour && first.minute === minute, 'الوقت غير متاح بسبب تغيير التوقيت');
            for (let offset = 0; offset < input.weeks; offset++)
            {
                const start = first.plus({ weeks: offset });
                assert(start.hour === hour && start.minute === minute, 'الوقت غير متاح بسبب تغيير التوقيت');
                const end = start.plus({ minutes: slot.duration });
                await ensureFreeTime(owner, start.toJSDate(), end.toJSDate(), session);
                const recurrenceId = `${input.requestKey}:${index}`;
                const [lesson] = await Session.create([
                    {
                        owner,
                        title: slot.kind === 'group' ? book.name : book.subject || 'حصة فردية',
                        type: slot.kind,
                        group: slot.kind === 'group' ? book._id : undefined,
                        enrollment: slot.kind === 'individual' ? book._id : undefined,
                        student: slot.kind === 'individual' ? book.student : undefined,
                        subject: subjectsFor(book, slot.subjects).join('، '),
                        subjects: subjectsFor(book, slot.subjects),
                        startsAt: start.toJSDate(),
                        endsAt: end.toJSDate(),
                        status: 'scheduled',
                        notebook: true,
                        recurrenceId,
                        requestKey: `${recurrenceId}:${offset}`,
                        scheduleBatch: input.requestKey,
                        scheduleBatchPayload: payload,
                    },
                ], { session });
                created.push(lesson);
            }
        }
        await audit(owner, 'notebook.weekly-plan', 'Session', created[0]._id, session,
        {
            count: created.length,
            weeks: input.weeks,
        });
        return created;
    });
}
