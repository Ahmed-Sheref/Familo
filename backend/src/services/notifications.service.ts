import { DateTime } from 'luxon';
import { Invoice } from '../models/invoice.model.js';
import { Session } from '../models/lesson-session.model.js';
import { Notification } from '../models/notification.model.js';
import { Subscription } from '../models/subscription.model.js';
import { subscriptionViews } from './lesson-credits.service.js';
import { settings } from './workspace-access.js';

export async function refreshNotifications(owner: string)
{
    const config = await settings(owner);
    const now = new Date();
    const soon = DateTime.fromJSDate(now)
        .setZone(config.timezone)
        .plus({ days: config.expiryWarningDays })
        .toJSDate();
    const [subscriptions, unpaid, lessons, makeups] = await Promise.all([
        Subscription.find({ owner, status: 'active', postpaid: { $ne: true }, startsAt: { $lte: now } })
            .populate('student', 'fullName')
            .lean(),
        Invoice.find({ owner, outstandingAmount: { $gt: 0 }, collectionPaused: { $ne: true } })
            .populate('student', 'fullName')
            .lean(),
        Session.find(
            { owner, status: 'scheduled', startsAt: { $gte: now, $lte: new Date(now.getTime() + 86400000) } },
        ).lean(),
        Session.find({ owner, status: 'scheduled', makeupOf: { $exists: true } }).lean(),
    ]);
    const views = await subscriptionViews(owner, subscriptions);
    const alerts: any[] = [];
    for (const sub of views)
    {
        const studentName = sub.student?.fullName ?? '';
        if (sub.endsAt < now)
        {
            alerts.push(
                {
                    key: `expired:${sub._id}`,
                    type: 'expired',
                    title: 'اشتراك منتهٍ',
                    message: `انتهى اشتراك ${studentName}`,
                    href: `/students/${sub.student._id}`,
                },
            );
        }
        else if (sub.endsAt <= soon)
        {
            alerts.push(
                {
                    key: `expiring:${sub._id}`,
                    type: 'expiring',
                    title: 'اشتراك يقترب من الانتهاء',
                    message: `راجع تجديد اشتراك ${studentName}`,
                    href: `/subscriptions`,
                },
            );
        }
        if (
            sub.endsAt >= now
            && sub.remainingCredits !== null
            && sub.remainingCredits <= config.lowCreditThreshold
        )
        {
            alerts.push(
                {
                    key: `low:${sub._id}`,
                    type: 'low_credits',
                    title: 'رصيد حصص منخفض',
                    message: `${studentName}: ${sub.remainingCredits} حصص متبقية`,
                    href: `/students/${sub.student._id}`,
                },
            );
        }
    }
    for (const invoice of unpaid)
    {
        alerts.push(
            {
                key: `invoice:${invoice._id}`,
                type: 'unpaid',
                title: invoice.dueDate < now ? 'فاتورة متأخرة' : 'فاتورة غير مسددة',
                message: `مستحقات ${invoice.student?.fullName ?? ''}`,
                href: '/payments',
            },
        );
    }
    for (const lesson of lessons)
    {
        alerts.push(
            {
                key: `lesson:${lesson._id}`,
                type: 'upcoming',
                title: 'حصة قادمة',
                message: lesson.title,
                href: `/sessions/${lesson._id}`,
            },
        );
    }
    for (const lesson of makeups)
    {
        alerts.push(
            {
                key: `makeup:${lesson._id}`,
                type: 'makeup',
                title: 'حصة تعويضية معلقة',
                message: lesson.title,
                href: `/sessions/${lesson._id}`,
            },
        );
    }
    const keys = alerts.map((a) => a.key);
    if (alerts.length)
    {
        await Notification.bulkWrite(
            alerts.map((a) => (
                {
                    updateOne:
                    {
                        filter: { owner, key: a.key },
                        update: { $set: { ...a, active: true }, $setOnInsert: { owner, read: false } },
                        upsert: true,
                    },
                }
            )),
        );
    }
    await Notification.updateMany(
        { owner, key: { $nin: keys }, active: true },
        { $set: { active: false } },
    );
    return Notification.find({ owner, active: true })
        .sort({ read: 1, createdAt: -1 })
        .limit(100)
        .lean();
}
