import type { Request, Response } from 'express';
import type { Model } from 'mongoose';
import { z } from 'zod';
import { Attendance } from '../models/attendance.model.js';
import { Enrollment } from '../models/enrollment.model.js';
import { Group } from '../models/group.model.js';
import { Invoice } from '../models/invoice.model.js';
import { CreditTransaction } from '../models/lesson-credit-transaction.model.js';
import { Session } from '../models/lesson-session.model.js';
import { Payment } from '../models/payment.model.js';
import { Student } from '../models/student.model.js';
import { SubscriptionPlan } from '../models/subscription-plan.model.js';
import { Subscription } from '../models/subscription.model.js';
import { subscriptionViews } from '../services/lesson-credits.service.js';
import { audit, owned } from '../services/workspace-access.js';
import { assert } from '../utils/errors.js';
import { transaction } from '../utils/transaction.js';
import { id } from '../validators/request-schemas.js';
const resources: Record<
    string,
    { model: Model<any>; populate?: any; search?: string[]; filters?: string[]; sort?: any; }
> =
{
    students:
    {
        model: Student,
        search: ['fullName', 'phone', 'guardianName', 'guardianPhone'],
        filters: ['status'],
    },
    groups: { model: Group, search: ['name', 'subject'], filters: ['status'] },
    enrollments:
    {
        model: Enrollment,
        populate: [
            { path: 'student', select: 'fullName phone status' },
            { path: 'group', select: 'name subject' },
        ],
        filters: ['student', 'group', 'status'],
    },
    'subscription-plans': { model: SubscriptionPlan, search: ['name'], filters: ['type', 'active'] },
    subscriptions:
    {
        model: Subscription,
        populate: [
            { path: 'student', select: 'fullName' },
            { path: 'enrollment', populate: { path: 'group', select: 'name' } },
            { path: 'plan' },
        ],
        filters: ['student', 'enrollment', 'type', 'status'],
        sort: { startsAt: -1 },
    },
    sessions:
    {
        model: Session,
        populate: [
            { path: 'student', select: 'fullName' },
            { path: 'group', select: 'name' },
            { path: 'makeupOf', populate: { path: 'session', select: 'title startsAt' } },
        ],
        search: ['title', 'subject'],
        filters: ['student', 'group', 'status'],
        sort: { startsAt: -1 },
    },
    attendance:
    {
        model: Attendance,
        populate: [
            { path: 'student', select: 'fullName phone' },
            { path: 'session', select: 'title startsAt status makeupOf notebook replaces' },
            { path: 'enrollment', select: 'subject group' },
            { path: 'subscription' },
        ],
        filters: ['student', 'session', 'status', 'enrollment'],
    },
    invoices:
    {
        model: Invoice,
        populate: [
            { path: 'student', select: 'fullName' },
            {
                path: 'subscription',
                select: 'type termName postpaid quota startsAt',
                populate:
                {
                    path: 'enrollment',
                    select: 'subject group',
                    populate: { path: 'group', select: 'name' },
                },
            },
        ],
        filters: ['student', 'subscription', 'status'],
        sort: { dueDate: -1 },
    },
    payments:
    {
        model: Payment,
        populate: [{ path: 'student', select: 'fullName' },
        {
            path: 'allocations.invoice',
            populate:
            {
                path: 'subscription',
                select: 'type termName postpaid quota startsAt',
                populate:
                {
                    path: 'enrollment',
                    select: 'subject group',
                    populate: { path: 'group', select: 'name' },
                },
            },
        }],
        filters: ['student', 'method'],
        sort: { paymentDate: -1 },
    },
    'credit-transactions':
    {
        model: CreditTransaction,
        populate: [
            { path: 'student', select: 'fullName' },
            { path: 'session', select: 'title' },
        ],
        filters: ['student', 'subscription', 'enrollment', 'attendance', 'type'],
        sort: { createdAt: -1 },
    },
    'makeup-lessons':
    {
        model: Session,
        populate: [
            { path: 'student', select: 'fullName' },
            { path: 'makeupOf', populate: { path: 'session', select: 'title startsAt' } },
        ],
        filters: ['student', 'status'],
        sort: { startsAt: -1 },
    },
};
const listQuery = z
    .object(
        {
            page: z.coerce.number().int().min(1).default(1),
            limit: z.coerce.number().int().min(1).max(100).default(20),
            search: z.string().max(200).optional(),
            from: z.string().datetime({ offset: true }).optional(),
            to: z.string().datetime({ offset: true }).optional(),
            status: z.string().max(30).optional(),
            type: z.string().max(50).optional(),
            method: z.string().max(30).optional(),
            active: z.enum(['true', 'false']).optional(),
            student: id.optional(),
            enrollment: id.optional(),
            subscription: id.optional(),
            session: id.optional(),
            group: id.optional(),
            attendance: id.optional(),
        },
    )
    .strict();
export function listResource(name: string)
{
    return async (req: Request, res: Response) =>
    {
        const config = resources[name]!;
        const query = listQuery.parse(req.query);
        const filter: any = { owner: req.user.id };
        for (const key of config.filters ?? [])
        {
            const v = query[key as keyof typeof query];
            if (v !== undefined)
            {
                filter[key] = key === 'active' ? v === 'true' : v;
            }
        }
        if (query.student && ['sessions', 'makeup-lessons'].includes(name))
        {
            delete filter.student;
            const sessionIds = await Attendance.find({ owner: req.user.id, student: query.student }).distinct(
                'session',
            );
            filter._id = { $in: sessionIds };
        }
        if (name === 'attendance' && query.group)
        {
            const enrollmentIds = await Enrollment.find({ owner: req.user.id, group: query.group }).distinct(
                '_id',
            );
            filter.enrollment = query.enrollment
                ? { $in: enrollmentIds.filter((e) => String(e) === query.enrollment) }
                : { $in: enrollmentIds };
        }
        if (query.search && config.search)
        {
            const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            filter.$or = config.search.map((key) => ({ [key]: { $regex: escaped, $options: 'i' } }));
        }
        if (name === 'makeup-lessons')
        {
            filter.makeupOf = { $exists: true };
        }
        if (query.from || query.to)
        {
            const dateKey = ['sessions', 'makeup-lessons'].includes(name)
                ? 'startsAt'
                : name === 'payments'
                ? 'paymentDate'
                : name === 'subscriptions'
                ? 'startsAt'
                : name === 'invoices'
                ? 'invoiceDate'
                : 'createdAt';
            filter[dateKey] =
            {
                ...(query.from ? { $gte: new Date(query.from) } : {}),
                ...(query.to ? { $lte: new Date(query.to) } : {}),
            };
        }
        let request = config.model
            .find(filter)
            .sort(config.sort ?? { createdAt: -1 })
            .skip((query.page - 1) * query.limit)
            .limit(query.limit);
        if (config.populate)
        {
            request = request.populate(config.populate);
        }
        const [docs, total] = await Promise.all([request.lean(), config.model.countDocuments(filter)]);
        const data = name === 'subscriptions' ? await subscriptionViews(req.user.id, docs) : docs;
        res.json(
            {
                success: true,
                data,
                meta: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) },
            },
        );
    };
}
export function getResource(name: string)
{
    return async (req: Request, res: Response) =>
    {
        const config = resources[name]!;
        const doc = await owned(config.model, req.user.id, id.parse(req.params.id));
        if (config.populate)
        {
            await doc.populate(config.populate);
        }
        res.json(
            {
                success: true,
                data: name === 'subscriptions' ? (await subscriptionViews(req.user.id, [doc]))[0] : doc,
            },
        );
    };
}
export function saveResource(
    name: 'students' | 'groups' | 'subscription-plans',
    schema: z.ZodTypeAny,
    update = false,
)
{
    return async (req: Request, res: Response) =>
    {
        const input = schema.parse(req.body) as Record<string, any>;
        const config = resources[name]!;
        const result = await transaction(async (session) =>
        {
            if (name === 'groups' && update)
            {
                const count = await Enrollment.countDocuments(
                    { owner: req.user.id, group: id.parse(req.params.id), status: 'active' },
                ).session(session);
                assert(input.capacity == null || input.capacity >= count, 'السعة أقل من عدد الطلاب المسجلين');
            }
            const doc = update
                ? await owned(config.model, req.user.id, id.parse(req.params.id), session)
                : new config.model({ owner: req.user.id, ...input });
            if (update)
            {
                Object.assign(doc, input);
            }
            await doc.save({ session });
            await audit(
                req.user.id,
                `${name}.${update ? 'update' : 'create'}`,
                config.model.modelName,
                doc._id,
                session,
            );
            return doc;
        });
        res.status(update ? 200 : 201).json({ success: true, data: result });
    };
}
