import { DateTime } from 'luxon';
import { Types } from 'mongoose';
import { Attendance } from '../models/attendance.model.js';
import { Group } from '../models/group.model.js';
import { Invoice } from '../models/invoice.model.js';
import { Session } from '../models/lesson-session.model.js';
import { Payment } from '../models/payment.model.js';
import { Student } from '../models/student.model.js';
import { Subscription } from '../models/subscription.model.js';
import { subscriptionViews } from './lesson-credits.service.js';
import { refreshNotifications } from './notifications.service.js';
import { settings } from './workspace-access.js';

export async function dashboard(owner: string)
{
    const config = await settings(owner);
    const now = DateTime.now().setZone(config.timezone);
    const month = now.startOf('month');
    const match = { owner: new Types.ObjectId(owner) };
    const [
        students,
        groups,
        activeGroups,
        today,
        completed,
        upcoming,
        paymentSum,
        outstanding,
        recent,
        subscriptions,
        chartPayments,
        attendance,
    ] = await Promise.all([
        Student.aggregate([{ $match: match }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
        Group.countDocuments({ owner }),
        Group.countDocuments({ owner, status: 'active' }),
        Session.find(
            { owner, startsAt: { $gte: now.startOf('day').toJSDate(), $lte: now.endOf('day').toJSDate() } },
        )
            .populate('group', 'name')
            .populate('student', 'fullName')
            .sort({ startsAt: 1 })
            .lean(),
        Session.countDocuments({ owner, status: 'completed' }),
        Session.countDocuments({ owner, status: 'scheduled', startsAt: { $gte: now.toJSDate() } }),
        Payment.aggregate([
            {
                $match:
                {
                    ...match,
                    reversedAt: { $exists: false },
                    paymentDate: { $gte: month.toJSDate(), $lte: now.endOf('month').toJSDate() },
                },
            },
            { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        Invoice.aggregate([
            { $match: match },
            { $group: { _id: null, total: { $sum: '$outstandingAmount' } } },
        ]),
        Payment.find({ owner, reversedAt: { $exists: false } })
            .populate('student', 'fullName')
            .sort({ paymentDate: -1 })
            .limit(5)
            .lean(),
        Subscription.find(
            { owner, status: 'active', postpaid: { $ne: true }, startsAt: { $lte: now.toJSDate() } },
        ).lean(),
        Payment.aggregate([
            {
                $match:
                {
                    ...match,
                    reversedAt: { $exists: false },
                    paymentDate:
                    {
                        $gte: month.minus({ months: 5 }).toJSDate(),
                        $lte: now.endOf('month').toJSDate(),
                    },
                },
            },
            {
                $group:
                {
                    _id:
                    {
                        $dateToString: { format: '%Y-%m', date: '$paymentDate', timezone: config.timezone },
                    },
                    amount: { $sum: '$amount' },
                },
            },
            { $sort: { _id: 1 } },
        ]),
        Attendance.aggregate([
            { $match: { ...match, status: { $ne: 'pending' } } },
            { $lookup: { from: 'sessions', localField: 'session', foreignField: '_id', as: 'lesson' } },
            { $unwind: '$lesson' },
            { $match: { 'lesson.status': 'completed' } },
            { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
    ]);
    const views = await subscriptionViews(owner, subscriptions);
    const counts = Object.fromEntries(students.map((s) => [s._id, s.count]));
    const revenueChart = Array.from({ length: 6 }, (_, i) =>
    {
        const date = month.minus({ months: 5 - i });
        const key = date.toFormat('yyyy-MM');
        return (
            {
                month: date.setLocale('ar').toFormat('LLL'),
                period: key,
                amount: chartPayments.find((p) => p._id === key)?.amount ?? 0,
            }
        );
    });
    return (
        {
            stats:
            {
                totalStudents: students.reduce((s, a) => s + a.count, 0),
                activeStudents: counts.active ?? 0,
                inactiveStudents: counts.inactive ?? 0,
                archivedStudents: counts.archived ?? 0,
                totalGroups: groups,
                activeGroups,
                todayLessons: today.filter((s) => s.status !== 'cancelled').length,
                completedLessons: completed,
                upcomingLessons: upcoming,
                lowBalances: new Set(
                    views
                        .filter(
                            (s) => s.effectiveStatus === 'active'
                                && s.remainingCredits !== null
                                && s.remainingCredits <= config.lowCreditThreshold,
                        )
                        .map((s) => String(s.student)),
                ).size,
                expiredSubscriptions: views.filter((s) => s.effectiveStatus === 'expired').length,
                expiringSoon: views.filter(
                    (s) => s.effectiveStatus === 'active'
                        && s.endsAt <= now.plus({ days: config.expiryWarningDays }).toJSDate(),
                ).length,
                collectedThisMonth: paymentSum[0]?.total ?? 0,
                monthlyRevenue: paymentSum[0]?.total ?? 0,
                outstanding: outstanding[0]?.total ?? 0,
            },
            today,
            recentPayments: recent,
            revenueChart,
            attendanceChart: attendance.map((a) => ({ status: a._id, count: a.count })),
            alerts: await refreshNotifications(owner),
        }
    );
}
