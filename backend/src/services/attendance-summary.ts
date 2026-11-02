import { DateTime } from 'luxon';
import { z } from 'zod';
import { Attendance } from '../models/attendance.model.js';
import { Enrollment } from '../models/enrollment.model.js';
import { Session } from '../models/lesson-session.model.js';
import { Student } from '../models/student.model.js';
import { Subscription } from '../models/subscription.model.js';
import { User } from '../models/user.model.js';
import { assert } from '../utils/errors.js';
import { id } from '../validators/request-schemas.js';
import { owned, settings } from './workspace-access.js';

export const summaryQuery = z.object(
    {
        cycle: id.optional(),
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        language: z.enum(['ar', 'en']).default('ar'),
    },
).strict().refine(v => Boolean(v.cycle) !== Boolean(v.from || v.to), 'اختر دورة أو فترة زمنية');

export async function attendanceSummary(owner: string, studentId: string, input: z.infer<typeof summaryQuery>)
{
    const [student, config, teacher] = await Promise.all([
        owned(Student, owner, studentId),
        settings(owner),
        User.findById(owner).select('name').lean(),
    ]);
    const en = input.language === 'en';
    let from: DateTime;
    let to: DateTime;
    let cycle: any;
    if (input.cycle)
    {
        cycle = await owned(Subscription, owner, input.cycle);
        assert(String(cycle.student) === studentId, 'الدورة لا تخص الطالب', 404);
        const previous = await Subscription.findOne(
            {
                owner,
                enrollment: cycle.enrollment,
                _id: { $ne: cycle._id },
                startsAt: { $lt: cycle.startsAt },
            },
        ).sort({ startsAt: -1 });
        const enrollment = await owned(Enrollment, owner, String(cycle.enrollment));
        from = DateTime.fromJSDate(
            previous?.cycleClosed && cycle.postpaid && cycle.quota !== null
                ? new Date(previous.endsAt.getTime() + 1)
                : new Date(enrollment.notebook?.startedAt ?? cycle.startsAt),
        ).setZone(config.timezone);
        // Open cycles have no calendar end; explicitly recorded future attendance is included below.
        to = DateTime.fromMillis(Math.min(cycle.endsAt.getTime(), Date.now())).setZone(config.timezone);
        if (from > DateTime.fromJSDate(cycle.startsAt))
        {
            from = DateTime.fromJSDate(cycle.startsAt).setZone(config.timezone);
        }
    }
    else
    {
        from = DateTime.fromISO(input.from ?? '', { zone: config.timezone }).startOf('day');
        to = DateTime.fromISO(input.to ?? '', { zone: config.timezone }).endOf('day');
        assert(
            from.isValid && to.isValid && from <= to && to.diff(from, 'days').days <= 1098,
            'حدد فترة صحيحة لا تتجاوز ثلاث سنوات',
        );
    }
    const rows = await Attendance.find(
        { owner, student: studentId, ...(cycle ? { enrollment: cycle.enrollment } : {}) },
    ).populate('session').lean();
    if (cycle)
    {
        const recorded = rows.filter(a =>
            a.session && a.session.status !== 'scheduled'
            && (String(a.subscription) === String(cycle._id) || !a.subscription)
        );
        const latest = recorded.reduce(
            (value, row) => Math.max(value, row.session.startsAt.getTime()),
            to.toMillis(),
        );
        to = DateTime.fromMillis(Math.min(latest, cycle.endsAt.getTime())).setZone(config.timezone);
        if (to < from)
        {
            to = from;
        }
    }
    if (cycle && (!cycle.postpaid || cycle.quota === null))
    {
        from = DateTime.fromJSDate(cycle.startsAt).setZone(config.timezone);
    }
    else if (
        cycle
        && !await Subscription.exists(
            { owner, enrollment: cycle.enrollment, startsAt: { $lt: cycle.startsAt } },
        )
    )
    {
        const earliest = rows.filter(a =>
            a.session
        ).sort((a, b) => a.session.startsAt - b.session.startsAt)[0];
        if (earliest && earliest.session.startsAt < from.toJSDate())
        {
            from = DateTime.fromJSDate(earliest.session.startsAt).setZone(config.timezone);
        }
    }
    const entries = rows.filter(a =>
    {
        const lesson = a.session;
        if (!lesson || lesson.status === 'scheduled')
        {
            return false;
        }
        if (cycle && String(a.subscription) === String(cycle._id))
        {
            return true;
        }
        if (cycle && a.subscription && String(a.subscription) !== String(cycle._id))
        {
            return false;
        }
        const time = lesson.startsAt.getTime();
        return time >= from.toMillis() && time <= to.toMillis();
    }).sort((a, b) => a.session.startsAt - b.session.startsAt || String(a._id).localeCompare(String(b._id)));
    const format = (at: Date) =>
        DateTime.fromJSDate(at).setZone(config.timezone).setLocale(en ? 'en' : 'ar').toFormat(
            'cccc dd/LL/yyyy · h:mm a',
        );
    const statusText = (a: any) =>
    {
        const lesson = a.session;
        if (lesson.status === 'postponed')
        {
            return en ? 'Postponed · not counted' : 'حصة مؤجلة · غير محسوبة';
        }
        if (lesson.status === 'cancelled')
        {
            return en ? 'Cancelled · not counted' : 'حصة ملغاة · غير محسوبة';
        }
        const kind = lesson.replaces || lesson.makeupOf
            ? en ? 'Makeup lesson' : 'حصة تعويضية'
            : en
            ? 'Completed lesson'
            : 'حصة مكتملة';
        const attendance = ['present', 'late'].includes(a.status)
            ? en ? 'attended' : 'حاضر'
            : a.status === 'excused'
            ? en ? 'excused' : 'غائب بعذر'
            : en
            ? 'absent'
            : 'غائب';
        return `${kind} · ${attendance}${a.deduct ? '' : en ? ' · not counted' : ' · غير محسوبة'}`;
    };
    const present =
        entries.filter(a => a.session.status === 'completed' && ['present', 'late'].includes(a.status))
            .length;
    const absent =
        entries.filter(a => a.session.status === 'completed' && ['absent', 'excused'].includes(a.status))
            .length;
    const postponed = entries.filter(a => a.session.status === 'postponed').length;
    const start = entries.length && entries[0]!.session.startsAt < from.toJSDate()
        ? entries[0]!.session.startsAt
        : from.toJSDate();
    const period = `${DateTime.fromJSDate(start).setZone(config.timezone).toFormat('dd/LL/yyyy')} — ${
        to.toFormat('dd/LL/yyyy')
    }`;
    const text = [
        en ? 'Attendance summary' : 'ملخص متابعة الحصص',
        en ? `Student: ${student.fullName}` : `الطالب: ${student.fullName}`,
        en ? `Period: ${period}` : `الفترة: ${period}`,
        '',
        en
            ? 'Dear parent, here is your child’s lesson record:'
            : 'ولي الأمر الكريم، إليك تفاصيل متابعة الحصص خلال هذه الفترة:',
        '',
        ...entries.map(a => `• ${format(a.session.startsAt)}\n  ${statusText(a)}`),
        ...(entries.length
            ? []
            : [en ? 'No recorded lessons during this period.' : 'لا توجد حصص مسجلة خلال هذه الفترة.']),
        '',
        en
            ? `Attended: ${present} · Absent: ${absent} · Postponed: ${postponed}`
            : `الحضور: ${present} · الغياب: ${absent} · المؤجل: ${postponed}`,
        '',
        en
            ? 'Thank you for following your child’s progress.'
            : 'شكرًا لمتابعتكم، ونتمنى لطالبنا دوام التوفيق.',
        (teacher as any)?.name ?? config.businessName,
    ].join('\n');
    return { text, count: entries.length, present, absent, postponed };
}
