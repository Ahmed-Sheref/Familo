import type { ClientSession } from 'mongoose';
import { z } from 'zod';
import { Attendance } from '../models/attendance.model.js';
import { Enrollment } from '../models/enrollment.model.js';
import { Group } from '../models/group.model.js';
import { Invoice } from '../models/invoice.model.js';
import { Session } from '../models/lesson-session.model.js';
import { Student } from '../models/student.model.js';
import { Subscription } from '../models/subscription.model.js';
import { User } from '../models/user.model.js';
import { assert } from '../utils/errors.js';
import { transaction } from '../utils/transaction.js';
import { lessonSubjects, subjectsFor } from '../validators/lesson-content.js';
import { id } from '../validators/request-schemas.js';
import { ledger, subscriptionViews } from './lesson-credits.service.js';
import { lessonFeedback } from './lesson-feedback.js';
import { lockCalendar } from './schedule-conflicts.js';
import { audit, owned } from './workspace-access.js';

const person = z.union([
    z.object({ student: id }).strict(),
    z.object({ fullName: z.string().trim().min(1).max(200), phone: z.string().trim().max(30).default('') })
        .strict(),
]);
async function resolveStudent(owner: string, input: z.infer<typeof person>, session: ClientSession)
{
    if ('student' in input)
    {
        const student = await owned(Student, owner, input.student, session);
        assert(student.status === 'active', 'اختر طالباً نشطاً');
        return student;
    }
    return (await Student.create([{ owner, ...input }], { session }))[0];
}
export const notebookRules = z.object(
    {
        mode: z.enum(['lessons', 'term']),
        quota: z.number().int().min(1).max(1000).default(4),
        price: z.number().int().min(1).max(1_000_000_000),
        termName: z.string().trim().max(200).default(''),
        termEndsAt: z.string().datetime({ offset: true }).optional(),
    },
).strict().superRefine((v, c) =>
{
    if (v.mode === 'term' && !v.termEndsAt)
    {
        c.addIssue({ code: 'custom', path: ['termEndsAt'], message: 'حدد آخر يوم في الترم' });
    }
});
export const newNotebook = z.object(
    {
        kind: z.enum(['group', 'individual']),
        name: z.string().trim().min(1).max(200),
        subject: z.string().trim().max(200).default(''),
        subjects: lessonSubjects.optional(),
        rules: notebookRules,
        students: z.array(person).min(1).max(100),
        requestKey: z.string().uuid(),
    },
).strict().refine(v => v.kind === 'group' || v.students.length === 1, 'الدفتر الفردي لطالب واحد');
export const notebookLesson = z.object(
    {
        startsAt: z.string().datetime({ offset: true }),
        subjects: lessonSubjects.optional(),
        duration: z.number().int().min(15).max(480).optional(),
        status: z.enum(['completed', 'postponed']),
        replaces: id.optional(),
        scheduleId: id.optional(),
        notes: z.string().trim().max(5000).default(''),
        rows: z.array(z.object({ enrollment: id, status: z.enum(['present', 'absent']) }).strict()).min(1)
            .max(
                1000,
            ),
        requestKey: z.string().uuid(),
    },
).strict();

async function bookScope(owner: string, kind: string, bookId: string, session?: ClientSession)
{
    assert(kind === 'group' || kind === 'individual', 'نوع الدفتر غير صالح');
    const book = await owned(kind === 'group' ? Group : Enrollment, owner, bookId, session);
    assert(kind === 'group' || !book.group, 'هذا القيد ضمن مجموعة');
    const filter = kind === 'group' ? { group: bookId } : { _id: bookId };
    const enrollments = await Enrollment.find({ owner, ...filter, status: 'active' }).sort({ _id: 1 })
        .session(session ?? null);
    return { book, enrollments };
}

export async function createNotebook(owner: string, input: z.infer<typeof newNotebook>)
{
    return transaction(async session =>
    {
        // Serializes creation and retries without introducing a second set of students.
        await User.updateOne({ _id: owner }, { $inc: { __v: 1 } }, { session });
        const previous = await Enrollment.findOne({ owner, 'notebook.requestKey': input.requestKey }).session(
            session,
        );
        if (previous)
        {
            return (
                { kind: previous.group ? 'group' : 'individual', _id: String(previous.group ?? previous._id) }
            );
        }
        const rules = { ...input.rules, startedAt: new Date(), requestKey: input.requestKey };
        const group = input.kind === 'group'
            ? (await Group.create([
                {
                    owner,
                    name: input.name,
                    subject: input.subject,
                    subjects: input.subjects,
                    capacity: null,
                    notebook: rules,
                },
            ], { session }))[0]
            : null;
        let first: any;
        for (const student of input.students)
        {
            const record = await resolveStudent(owner, student, session);
            const [enrollment] = await Enrollment.create([
                {
                    owner,
                    student: record._id,
                    group: group?._id,
                    subject: input.subject,
                    subjects: input.subjects,
                    notebook: rules,
                },
            ], { session });
            first ??= enrollment;
        }
        await audit(
            owner,
            'notebook.create',
            input.kind === 'group' ? 'Group' : 'Enrollment',
            group?._id ?? first._id,
            session,
        );
        return { kind: input.kind, _id: String(group?._id ?? first._id) };
    });
}

export async function configureNotebook(
    owner: string,
    kind: string,
    bookId: string,
    rules: z.infer<typeof notebookRules>,
)
{
    return transaction(async session =>
    {
        const { book, enrollments } = await bookScope(owner, kind, bookId, session);
        const config =
        {
            ...rules,
            startedAt: book.notebook?.startedAt ?? new Date(),
            requestKey: book.notebook?.requestKey,
        };
        book.notebook = config;
        await book.save({ session });
        for (const enrollment of enrollments)
        {
            enrollment.notebook =
            {
                ...config,
                startedAt: enrollment.notebook?.startedAt ?? config.startedAt,
            };
            enrollment.revision++;
            await enrollment.save({ session });
        }
        await audit(owner, 'notebook.configure', kind === 'group' ? 'Group' : 'Enrollment', bookId, session);
        return book;
    });
}

export async function addNotebookStudent(
    owner: string,
    kind: string,
    bookId: string,
    input: z.infer<typeof person>,
)
{
    return transaction(async session =>
    {
        assert(kind === 'group', 'يمكن إضافة طالب للمجموعة فقط');
        const group = await owned(Group, owner, bookId, session);
        assert(
            group.capacity == null
                || await Enrollment.countDocuments({ owner, group: bookId, status: 'active' }).session(
                        session,
                    )
                    < group.capacity,
            'المجموعة مكتملة العدد',
            409,
        );
        group.revision++;
        await group.save({ session });
        const student = await resolveStudent(owner, input, session);
        assert(
            !await Enrollment.exists({ owner, student: student._id, group: bookId, status: 'active' })
                .session(session),
            'الطالب موجود في المجموعة بالفعل',
            409,
        );
        const [enrollment] = await Enrollment.create([
            {
                owner,
                student: student._id,
                group: bookId,
                subject: group.subject,
                subjects: group.subjects,
                notebook: group.notebook,
            },
        ], { session });
        await audit(owner, 'notebook.add-student', 'Enrollment', enrollment._id, session);
        return enrollment;
    });
}
export { person as notebookStudent };

export async function invoiceCycle(owner: string, sub: any, dueDate: Date, session: ClientSession)
{
    const existing = await Invoice.findOne({ owner, subscription: sub._id }).session(session);
    if (existing)
    {
        if (existing.status === 'void')
        {
            Object.assign(existing,
            {
                dueDate,
                discount: 0,
                finalAmount: sub.price,
                outstandingAmount: sub.price,
                status: 'unpaid',
            });
            await existing.save({ session });
        }
        existing.collectionPaused = false;
        existing.dueDate = dueDate;
        await existing.save({ session });
        return existing;
    }
    const [invoice] = await Invoice.create([
        {
            owner,
            student: sub.student,
            subscription: sub._id,
            dueDate,
            originalAmount: sub.price,
            finalAmount: sub.price,
            outstandingAmount: sub.price,
        },
    ], { session });
    await audit(owner, 'notebook.amount-due', 'Invoice', invoice._id, session, { amount: sub.price });
    return invoice;
}

export async function openCycle(
    owner: string,
    enrollment: any,
    at: Date,
    session: ClientSession,
    correction = false,
)
{
    let sub = await Subscription.findOne(
        { owner, enrollment: enrollment._id, postpaid: true, cycleClosed: false },
    ).sort({ startsAt: 1, _id: 1 }).session(session);
    if (
        sub?.quota === null && at > sub.endsAt
        && (enrollment.notebook.mode === 'lessons' || new Date(enrollment.notebook.termEndsAt) >= at)
    )
    {
        sub.cycleClosed = true;
        await sub.save({ session });
        sub = null;
    }
    if (!sub)
    {
        const rules = enrollment.notebook;
        assert(rules, 'حدد نظام الدفع في الدفتر أولاً', 409);
        const term = rules.mode === 'term';
        assert(
            !term || new Date(rules.termEndsAt) >= at,
            'الترم انتهى؛ حدد موعد الترم الجديد من نظام الدفع',
            409,
        );
        [sub] = await Subscription.create([
            {
                owner,
                student: enrollment.student,
                enrollment: enrollment._id,
                type: 'term',
                termName: term ? rules.termName || 'ترم' : 'دورة حصص',
                startsAt: at,
                endsAt: term ? new Date(rules.termEndsAt) : new Date('2099-12-31T23:59:59Z'),
                price: rules.price,
                quota: term ? null : rules.quota,
                postpaid: true,
            },
        ], { session });
        await ledger(
            owner,
            sub,
            sub.quota ?? 0,
            'initial',
            `notebook:${sub._id}:initial`,
            'بداية دورة الدفتر',
            session,
        );
        // Term collection has a clear due date; lesson cycles are invoiced only on completion.
        if (term)
        {
            await invoiceCycle(owner, sub, sub.endsAt, session);
        }
    }
    if (!correction && at < sub.startsAt)
    {
        // Dates may be entered in any order; an open cycle keeps its attendance count.
        sub.startsAt = at;
        await sub.save({ session });
    }
    assert(
        sub.quota !== null || at >= sub.startsAt,
        'لا توجد دورة ترم تغطي تاريخ الحصة؛ راجع نظام الدفتر قبل التصحيح',
        409,
    );
    assert(sub.quota !== null || at <= sub.endsAt, 'الترم انتهى؛ حدد الترم الجديد أولاً', 409);
    return sub;
}

export async function recordNotebookLesson(
    owner: string,
    kind: string,
    bookId: string,
    input: z.infer<typeof notebookLesson>,
)
{
    return transaction(async session =>
    {
        await lockCalendar(owner, session);
        const { book, enrollments: allEnrollments } = await bookScope(owner, kind, bookId, session);
        const activeStudents = await Student.find(
            { owner, _id: { $in: allEnrollments.map(e => e.student) }, status: 'active' },
        ).distinct('_id').session(session);
        const activeIds = new Set(activeStudents.map(String));
        const enrollments = allEnrollments.filter(e => activeIds.has(String(e.student)));
        // Lock the book so simultaneous group saves and retries cannot double-count.
        book.revision++;
        await book.save({ session });
        const existing = await Session.findOne(
            {
                owner,
                notebook: true,
                $or: [{ requestKey: input.requestKey }, { completionKey: input.requestKey }],
            },
        )
            .session(session);
        const payload = JSON.stringify(
            { ...input, rows: [...input.rows].sort((a, b) => a.enrollment.localeCompare(b.enrollment)) },
        );
        if (existing)
        {
            assert(
                kind === 'group' ? String(existing.group) === bookId : String(existing.enrollment) === bookId,
                'مفتاح الحفظ مستخدم لدفتر آخر',
                409,
            );
            assert(existing.notebookPayload === payload, 'مفتاح الحفظ مستخدم لعملية مختلفة', 409);
            return existing;
        }
        assert(enrollments.length && enrollments.every(e => e.notebook), 'حدد نظام الدفع في الدفتر أولاً', 409);
        assert(
            new Set(input.rows.map(r => r.enrollment)).size === input.rows.length,
            'تكرار الطالب غير مسموح',
        );
        assert(
            input.rows.length === enrollments.length
                && input.rows.every(r => enrollments.some(e => String(e._id) === r.enrollment)),
            'قائمة الطلاب تغيرت؛ حدّث الدفتر',
            409,
        );
        const at = new Date(input.startsAt);
        if (input.scheduleId)
        {
            const scheduled = await owned(Session, owner, input.scheduleId, session);
            assert(
                !input.replaces || String(scheduled.replaces) === input.replaces,
                'التعويض لا يطابق الموعد',
                409,
            );
            if (scheduled.replaces)
            {
                input = { ...input, replaces: String(scheduled.replaces) };
            }
        }
        let original: any;
        if (input.replaces)
        {
            original = await owned(Session, owner, input.replaces, session);
            assert(
                original.notebook && (kind === 'group'
                    ? String(original.group) === bookId
                    : String(original.enrollment) === bookId),
                'الحصة الأصلية لا تخص الدفتر',
            );
            assert(
                original.status === 'postponed' || original.status === 'completed',
                'الحصة الأصلية غير صالحة للتعويض',
            );
            assert(at >= original.startsAt, 'التعويض يجب أن يلي الحصة الأصلية');
            assert(
                !await Session.exists(
                    {
                        owner,
                        replaces: original._id,
                        status: { $in: ['scheduled', 'completed'] },
                        ...(input.scheduleId ? { _id: { $ne: input.scheduleId } } : {}),
                    },
                ).session(
                    session,
                ),
                'تم تعويض هذه الحصة بالفعل',
                409,
            );
        }
        let lesson: any;
        if (input.scheduleId)
        {
            lesson = await owned(Session, owner, input.scheduleId, session);
            assert(
                lesson.notebook && lesson.status === 'scheduled',
                'الحصة اتسجلت بالفعل أو اتلغت؛ حدّث الجدول',
                409,
            );
            assert(
                kind === 'group' ? String(lesson.group) === bookId : String(lesson.enrollment) === bookId,
                'الحصة لا تخص الدفتر',
            );
            assert(lesson.startsAt.getTime() === at.getTime(), 'موعد الحصة تغير؛ حدّث الجدول', 409);
            Object.assign(lesson,
            {
                status: input.status,
                notes: input.notes,
                completionKey: input.requestKey,
                notebookPayload: payload,
                ...(input.subjects ? { subjects: input.subjects, subject: input.subjects.join('، ') } : {}),
            });
            await lesson.save({ session });
        }
        else
        {
            [lesson] = await Session.create([
                {
                    owner,
                    title: input.replaces ? 'حصة تعويضية' : 'حصة الدفتر',
                    type: kind,
                    group: kind === 'group' ? bookId : undefined,
                    enrollment: kind === 'individual' ? bookId : undefined,
                    student: kind === 'individual' ? enrollments[0].student : undefined,
                    subject: subjectsFor(book, input.subjects).join('، '),
                    subjects: subjectsFor(book, input.subjects),
                    startsAt: at,
                    endsAt: new Date(at.getTime() + (input.duration ?? 60) * 60000),
                    status: input.status,
                    notes: input.notes,
                    notebook: true,
                    replaces: input.replaces,
                    requestKey: input.requestKey,
                    notebookPayload: payload,
                },
            ], { session });
        }
        for (const enrollment of enrollments)
        {
            await Enrollment.updateOne({ _id: enrollment._id, owner }, { $inc: { revision: 1 } },
            {
                session,
            });
            const row = input.rows.find(r => r.enrollment === String(enrollment._id))!;
            // Follow the full chain: an absent makeup must not erase an earlier paid attendance.
            let ancestor = original;
            let alreadyCounted = false;
            while (ancestor && !alreadyCounted)
            {
                alreadyCounted = Boolean(
                    await Attendance.exists(
                        { owner, session: ancestor._id, enrollment: enrollment._id, deduct: true },
                    ).session(session),
                );
                ancestor = ancestor.replaces
                    ? await owned(Session, owner, String(ancestor.replaces), session)
                    : null;
            }
            const counts = input.status === 'completed' && row.status === 'present' && !alreadyCounted;
            const [attendance] = await Attendance.create([
                {
                    owner,
                    session: lesson._id,
                    student: enrollment.student,
                    enrollment: enrollment._id,
                    status: input.status === 'postponed' ? 'pending' : row.status,
                    deduct: counts,
                },
            ], { session });
            if (counts)
            {
                const sub = await openCycle(owner, enrollment, at, session);
                attendance.subscription = sub._id;
                await attendance.save({ session });
                await ledger(
                    owner,
                    sub,
                    -1,
                    'deduction',
                    `notebook:${attendance._id}:debit`,
                    'حصة مكتملة في الدفتر',
                    session,
                    { attendance: attendance._id, session: lesson._id },
                );
                const used = await Attendance.countDocuments({ owner, subscription: sub._id, deduct: true })
                    .session(session);
                if (sub.quota !== null && used >= sub.quota)
                {
                    sub.cycleClosed = true;
                    const charged = await Attendance.find({ owner, subscription: sub._id, deduct: true })
                        .distinct('session').session(session);
                    const last = await Session.findOne({ owner, _id: { $in: charged } }).sort(
                        { startsAt: -1 },
                    ).session(session);
                    sub.endsAt = last?.startsAt ?? at;
                    await sub.save({ session });
                    await invoiceCycle(owner, sub, new Date(Math.min(at.getTime(), Date.now())), session);
                }
            }
        }
        lesson.attendanceReceipt = await lessonFeedback(owner, lesson, enrollments, session);
        await lesson.save({ session });
        await audit(owner, 'notebook.lesson', 'Session', lesson._id, session, { status: input.status });
        return lesson;
    });
}

export async function undoNotebookLesson(owner: string, kind: string, bookId: string, lessonId: string)
{
    return transaction(async session =>
    {
        await lockCalendar(owner, session);
        const { book } = await bookScope(owner, kind, bookId, session);
        book.revision++;
        await book.save({ session });
        const lesson = await owned(Session, owner, lessonId, session);
        assert(
            lesson.notebook
                && (kind === 'group'
                    ? String(lesson.group) === bookId
                    : String(lesson.enrollment) === bookId),
            'الحصة لا تخص الدفتر',
        );
        if (lesson.status === 'cancelled')
        {
            return lesson;
        }
        assert(['completed', 'postponed'].includes(lesson.status), 'هذه الحصة لم تسجل بعد', 409);
        const latest = await Session.findOne(
            {
                owner,
                notebook: true,
                status: { $in: ['completed', 'postponed'] },
                ...(kind === 'group' ? { group: bookId } : { enrollment: bookId }),
            },
        ).sort({ createdAt: -1, _id: -1 }).session(session);
        assert(String(latest?._id) === lessonId, 'يمكن التراجع عن آخر حصة محفوظة فقط', 409);
        assert(
            !await Session.exists({ owner, replaces: lessonId, status: { $ne: 'cancelled' } }).session(
                session,
            ),
            'تراجع عن التعويض أولاً',
            409,
        );
        const rows = await Attendance.find({ owner, session: lessonId }).session(session);
        for (const row of rows.filter(r => r.deduct))
        {
            await Enrollment.updateOne({ owner, _id: row.enrollment }, { $inc: { revision: 1 } },
            {
                session,
            });
            const sub = await owned(Subscription, owner, String(row.subscription), session);
            const invoice = await Invoice.findOne({ owner, subscription: sub._id }).session(session);
            assert(!invoice || invoice.paidAmount === 0, 'لا يمكن التراجع بعد استلام دفعة عن الدورة', 409);
            await ledger(
                owner,
                sub,
                1,
                'reversal',
                `notebook:${row._id}:undo`,
                'التراجع عن آخر حصة في الدفتر',
                session,
                { attendance: row._id, session: lesson._id },
            );
            if (sub.cycleClosed)
            {
                sub.cycleClosed = false;
                sub.endsAt = new Date('2099-12-31T23:59:59Z');
                await sub.save({ session });
                if (invoice)
                {
                    Object.assign(invoice,
                    {
                        discount: invoice.originalAmount,
                        finalAmount: 0,
                        outstandingAmount: 0,
                        status: 'void',
                    });
                    await invoice.save({ session });
                }
            }
            row.deduct = false;
            row.status = 'pending';
            row.version++;
            await row.save({ session });
        }
        lesson.status = 'cancelled';
        await lesson.save({ session });
        await audit(owner, 'notebook.undo-lesson', 'Session', lesson._id, session);
        return lesson;
    });
}

export async function notebookData(owner: string, kind?: string, bookId?: string)
{
    if (kind && bookId)
    {
        await bookScope(owner, kind, bookId);
    }
    const [groups, enrollments, subscriptions, invoices] = await Promise.all([
        Group.find({ owner, status: 'active', ...(kind === 'group' ? { _id: bookId } : {}) }).lean(),
        Enrollment.find(
            {
                owner,
                status: 'active',
                ...(kind === 'group' ? { group: bookId } : kind ? { _id: bookId } : {}),
            },
        ).populate('student', 'fullName phone status').lean(),
        Subscription.find({ owner, status: 'active' }).sort({ startsAt: -1 }).lean(),
        Invoice.find({ owner, outstandingAmount: { $gt: 0 }, collectionPaused: { $ne: true } }).populate(
            'student',
            'fullName',
        ).sort({ dueDate: 1 }).lean(),
    ]);
    const views = await subscriptionViews(owner, subscriptions);
    const members: any[] = enrollments.filter(e => e.student?.status === 'active').map(e =>
    {
        const cycles = views.filter(s => String(s.enrollment) === String(e._id));
        const current = [...cycles].reverse().find(s => s.postpaid && !s.cycleClosed) ?? cycles.find(s =>
            s.postpaid
        )
            ?? cycles[0];
        const bills = invoices.filter(i => cycles.some(s => String(s._id) === String(i.subscription)));
        return (
            {
                ...e,
                cycle: current,
                invoices: bills,
                outstanding: bills.reduce((sum, i) => sum + i.outstandingAmount, 0),
            }
        );
    });
    const books = [
        ...groups.map(g => (
            { ...g, kind: 'group', members: members.filter(e => String(e.group) === String(g._id)) }
        )),
        ...members.filter(e => !e.group).map(e => (
            { ...e, kind: 'individual', name: e.student.fullName, members: [e] }
        )),
    ].filter(b => !kind || b.kind === kind);
    if (!kind)
    {
        return { books, invoices };
    }
    const book = books.find(b => String(b._id) === bookId);
    assert(book, 'الدفتر غير موجود', 404);
    const lessons = await Session.find(
        { owner, ...(kind === 'group' ? { group: bookId } : { enrollment: bookId }) },
    ).sort({ startsAt: -1 }).limit(60).lean();
    const attendance = await Attendance.find({ owner, session: { $in: lessons.map(s => s._id) } }).lean();
    return (
        {
            ...book,
            lessons: lessons.map(s => (
                { ...s, rows: attendance.filter(a => String(a.session) === String(s._id)) }
            )),
        }
    );
}
