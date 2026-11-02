import { DateTime } from 'luxon';
import { Attendance } from '../models/attendance.model.js';
import { Enrollment } from '../models/enrollment.model.js';
import { Group } from '../models/group.model.js';
import { Invoice } from '../models/invoice.model.js';
import { Session } from '../models/lesson-session.model.js';
import { Payment } from '../models/payment.model.js';
import { Student } from '../models/student.model.js';
import { Subscription } from '../models/subscription.model.js';
import { assert } from '../utils/errors.js';
import { subscriptionViews } from './lesson-credits.service.js';
import { owned, settings } from './workspace-access.js';

interface ReportPayment
{
    amount: number;
    paymentDate: Date;
    method: string;
    student?: { _id: unknown; fullName: string; };
    allocations: { invoice: unknown; amount: number; }[];
}

function paymentAmount(payment: any, invoiceIds?: Set<string>)
{
    return invoiceIds
        ? payment.allocations.reduce(
            (sum: number, allocation: any) =>
                sum + (invoiceIds.has(String(allocation.invoice)) ? allocation.amount : 0),
            0,
        )
        : payment.amount;
}

export async function reports(owner: string, from?: string, to?: string, student?: string, group?: string)
{
    const config = await settings(owner);
    if (student)
    {
        await owned(Student, owner, student);
    }
    if (group)
    {
        await owned(Group, owner, group);
    }
    const range: any = { ...(from ? { $gte: new Date(from) } : {}), ...(to ? { $lte: new Date(to) } : {}) };
    if (from && to)
    {
        assert(
            new Date(from) <= new Date(to)
                && new Date(to).getTime() - new Date(from).getTime() <= 1098 * 86400000,
            'اختر فترة صحيحة لا تتجاوز ثلاث سنوات',
        );
    }
    const personScope: any = { owner, ...(student ? { student } : {}) };
    let groupSubscriptions: any[] = [];
    if (group)
    {
        const enrollmentIds = await Enrollment.find({ ...personScope, group }).distinct('_id');
        groupSubscriptions = await Subscription.find({ owner, enrollment: { $in: enrollmentIds } }).distinct(
            '_id',
        );
    }
    const lessonScope: any =
    {
        owner,
        ...(group ? { group } : {}),
        ...(Object.keys(range).length ? { startsAt: range } : {}),
    };
    if (student)
    {
        lessonScope._id = { $in: await Attendance.find(personScope).distinct('session') };
    }
    const [invoices, sessions, subscriptionDocuments] = await Promise.all([
        Invoice.find({ ...personScope, ...(group ? { subscription: { $in: groupSubscriptions } } : {}) })
            .populate('student', 'fullName').sort({ dueDate: 1 }).lean(),
        Session.find(lessonScope).populate('group', 'name').populate('student', 'fullName').sort(
            { startsAt: -1 },
        ).lean(),
        Subscription.find(
            {
                ...personScope,
                ...(group ? { _id: { $in: groupSubscriptions } } : {}),
                ...(to ? { startsAt: { $lte: new Date(to) } } : {}),
                ...(from ? { endsAt: { $gte: new Date(from) } } : {}),
            },
        ).populate('student', 'fullName').populate('enrollment').sort({ startsAt: -1 }).lean(),
    ]);
    const invoiceIds = group ? new Set(invoices.map(invoice => String(invoice._id))) : undefined;
    const paymentScope: any =
    {
        ...personScope,
        reversedAt: { $exists: false },
        ...(group ? { 'allocations.invoice': { $in: invoices.map(invoice => invoice._id) } } : {}),
    };
    const previousRange = from && to
        ?
        {
            $gte: new Date(
                new Date(from).getTime() - (new Date(to).getTime() - new Date(from).getTime() + 1),
            ),
            $lt: new Date(from),
        }
        : undefined;
    const [paymentDocuments, previousPayments, attendance] = await Promise.all([
        Payment.find({ ...paymentScope, ...(Object.keys(range).length ? { paymentDate: range } : {}) })
            .populate('student', 'fullName').sort({ paymentDate: -1 }).lean(),
        previousRange
            ? Payment.find({ ...paymentScope, paymentDate: previousRange }).lean()
            : Promise.resolve([]),
        Attendance.find({ ...personScope, session: { $in: sessions.map(session => session._id) } }).populate(
            'student',
            'fullName',
        ).populate(
            { path: 'session', select: 'title startsAt group subject subjects status replaces makeupOf' },
        ).lean(),
    ]);
    // A receipt can cover more than one group. Only its matching allocations belong here.
    const payments = paymentDocuments.map((payment: any): ReportPayment => (
        {
            ...payment,
            amount: paymentAmount(payment, invoiceIds),
            ...(invoiceIds
                ?
                {
                    allocations: payment.allocations.filter((allocation: any) =>
                        invoiceIds.has(String(allocation.invoice))
                    ),
                }
                : {}),
        }
    ));
    const revenue: Record<string, number> = {};
    const weekly: Record<string, number> = {};
    const monthly: Record<string, number> = {};
    const methods: Record<string, number> = {};
    const byStudent: Record<string, { name: string; total: number; }> = {};
    for (const payment of payments)
    {
        const day = DateTime.fromJSDate(payment.paymentDate).setZone(config.timezone);
        const dayKey = day.toISODate()!;
        revenue[dayKey] = (revenue[dayKey] ?? 0) + payment.amount;
        const weekKey = day.startOf('week').toISODate()!;
        weekly[weekKey] = (weekly[weekKey] ?? 0) + payment.amount;
        const monthKey = day.toFormat('yyyy-MM');
        monthly[monthKey] = (monthly[monthKey] ?? 0) + payment.amount;
        methods[payment.method] = (methods[payment.method] ?? 0) + payment.amount;
        const studentId = String(payment.student?._id);
        byStudent[studentId] ??= { name: payment.student?.fullName ?? '', total: 0 };
        byStudent[studentId]!.total += payment.amount;
    }
    const attendanceStats: Record<string, number> =
    {
        present: 0,
        absent: 0,
        excused: 0,
        late: 0,
        pending: 0,
    };
    const performance: Record<string, any> = {};
    for (const record of attendance)
    {
        if (record.session?.status !== 'completed')
        {
            continue;
        }
        attendanceStats[record.status] = (attendanceStats[record.status] ?? 0) + 1;
        const studentId = String(record.student?._id);
        performance[studentId] ??=
        {
            student: studentId,
            name: record.student?.fullName,
            present: 0,
            absent: 0,
            excused: 0,
            late: 0,
            pending: 0,
            total: 0,
        };
        performance[studentId][record.status]++;
        performance[studentId].total++;
    }
    const completed = sessions.filter(session => session.status === 'completed');
    const collectible = invoices.filter(invoice =>
        invoice.status !== 'void' && !invoice.collectionPaused && invoice.outstandingAmount > 0
    );
    const dueNow = collectible.filter(invoice => invoice.dueDate <= new Date());
    const received = payments.reduce((sum, payment) => sum + payment.amount, 0);
    const previousRevenue = previousPayments.reduce(
        (sum, payment) => sum + paymentAmount(payment, invoiceIds),
        0,
    );
    const attended = (attendanceStats.present ?? 0) + (attendanceStats.late ?? 0);
    const decisions = attended + (attendanceStats.absent ?? 0) + (attendanceStats.excused ?? 0);
    const series = (values: Record<string, number>) =>
        Object.entries(values).sort().map(([date, amount]) => ({ date, amount }));
    return (
        {
            summary:
            {
                revenue: received,
                previousRevenue,
                revenueChange: previousRevenue > 0
                    ? (received - previousRevenue) / previousRevenue * 100
                    : null,
                paid: invoices.reduce((sum, invoice) => sum + invoice.paidAmount, 0),
                outstanding: dueNow.reduce((sum, invoice) => sum + invoice.outstandingAmount, 0),
                upcoming: collectible.filter(invoice => invoice.dueDate > new Date()).reduce(
                    (sum, invoice) => sum + invoice.outstandingAmount,
                    0,
                ),
                invoiced: invoices.reduce((sum, invoice) => sum + invoice.finalAmount, 0),
                completed: completed.length,
                cancelled: sessions.filter(session => session.status === 'cancelled').length,
                postponed: sessions.filter(session => session.status === 'postponed').length,
                makeup: sessions.filter(session => session.makeupOf || session.replaces).length,
                teachingHours: completed.reduce(
                    (sum, session) => sum + (session.endsAt.getTime() - session.startsAt.getTime()) / 3600000,
                    0,
                ),
                attendanceRate: decisions ? attended / decisions * 100 : null,
                studentCount: Object.keys(performance).length,
                debtors: new Set(dueNow.map(invoice => String(invoice.student?._id))).size,
            },
            dailyRevenue: series(revenue),
            weeklyRevenue: series(weekly),
            monthlyRevenue: series(monthly),
            paymentMethods: Object.entries(methods).map(([method, amount]) => ({ method, amount })),
            revenueByStudent: Object.values(byStudent).sort((a, b) => b.total - a.total),
            attendanceStats,
            performance: Object.values(performance),
            attendance,
            payments,
            invoices,
            unpaidInvoices: collectible,
            overdueInvoices: dueNow,
            sessions,
            subscriptions: await subscriptionViews(owner, subscriptionDocuments),
            note: 'الإيرادات والحضور حسب الفترة المختارة. المستحقات تعرض الأرصدة الحالية.',
        }
    );
}
