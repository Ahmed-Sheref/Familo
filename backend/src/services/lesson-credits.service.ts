import { type ClientSession, Types } from 'mongoose';
import type { z } from 'zod';
import { Invoice } from '../models/invoice.model.js';
import { CreditTransaction } from '../models/lesson-credit-transaction.model.js';
import { Subscription } from '../models/subscription.model.js';
import { assert } from '../utils/errors.js';
import { transaction } from '../utils/transaction.js';
import type { adjustmentSchema } from '../validators/request-schemas.js';
import { audit, owned } from './workspace-access.js';
export async function creditBalance(
    subscription: string,
    session?: ClientSession,
): Promise<number>
{
    const result = await CreditTransaction.aggregate([
        { $match: { subscription: new Types.ObjectId(subscription) } },
        { $group: { _id: null, balance: { $sum: '$credits' } } },
    ]).session(session ?? null);
    return result[0]?.balance ?? 0;
}
export async function lockSubscription(owner: string, id: string, session: ClientSession)
{
    const sub = await Subscription.findOneAndUpdate(
        { owner, _id: id },
        { $inc: { revision: 1 } },
        { new: true, session },
    );
    assert(sub, 'الاشتراك غير موجود', 404);
    return sub;
}
export async function ledger(
    owner: string,
    sub: any,
    credits: number,
    type: string,
    key: string,
    description: string,
    session: ClientSession,
    extra: Record<string, unknown> = {},
)
{
    return (
        await CreditTransaction.create(
            [
                {
                    owner,
                    student: sub.student,
                    enrollment: sub.enrollment,
                    subscription: sub._id,
                    credits,
                    type,
                    idempotencyKey: key,
                    description,
                    createdBy: owner,
                    ...extra,
                },
            ],
            { session },
        )
    )[0];
}
export async function subscriptionViews(owner: string, docs: any[], session?: ClientSession)
{
    if (!docs.length)
    {
        return [];
    }
    const ids = docs.map((d) => new Types.ObjectId(String(d._id)));
    const balances = await CreditTransaction.aggregate([
        { $match: { owner: new Types.ObjectId(owner), subscription: { $in: ids } } },
        {
            $group:
            {
                _id: '$subscription',
                balance: { $sum: '$credits' },
                consumed:
                {
                    $sum:
                    {
                        $cond: [
                            { $in: ['$type', ['deduction', 'reversal']] },
                            { $multiply: ['$credits', -1] },
                            0,
                        ],
                    },
                },
            },
        },
    ]).session(session ?? null);
    const index = new Map(balances.map((b) => [String(b._id), b]));
    const invoices = await Invoice.find({ owner, subscription: { $in: ids } })
        .session(session ?? null)
        .lean();
    const invoiceIndex = new Map(invoices.map((i) => [String(i.subscription), i]));
    return docs.map((d) =>
    {
        const s = d.toObject ? d.toObject() : d;
        const b = index.get(String(s._id));
        const invoice = invoiceIndex.get(String(s._id));
        return (
            {
                ...s,
                remainingCredits: s.quota === null ? null : (b?.balance ?? 0),
                consumedCredits: b?.consumed ?? 0,
                paymentStatus: invoice?.status ?? 'unpaid',
                paidAmount: invoice?.paidAmount ?? 0,
                outstandingAmount: invoice?.outstandingAmount ?? 0,
                effectiveStatus: s.status === 'cancelled'
                    ? 'cancelled'
                    : s.endsAt < new Date()
                    ? 'expired'
                    : s.startsAt > new Date()
                    ? 'upcoming'
                    : 'active',
            }
        );
    });
}
export async function adjustCredits(owner: string, input: z.infer<typeof adjustmentSchema>)
{
    return transaction(async (session) =>
    {
        const existing = await CreditTransaction.findOne(
            { owner, idempotencyKey: `manual:${input.idempotencyKey}` },
        ).session(session);
        if (existing)
        {
            assert(
                String(existing.subscription) === input.subscription
                    && existing.credits === input.credits
                    && existing.description === input.reason,
                'مفتاح العملية مستخدم لطلب مختلف',
                409,
            );
            return existing;
        }
        const sub = await lockSubscription(owner, input.subscription, session);
        assert(!sub.postpaid, 'الدورة تُحسب من دفتر الحصص؛ لا يمكن تعديل رصيدها يدويًا', 409);
        assert(sub.quota !== null, 'الاشتراك غير المحدود لا يحتاج تعديل رصيد');
        const balance = await creditBalance(String(sub._id), session);
        assert(
            balance + input.credits >= 0 || input.overrideInsufficient,
            'الرصيد غير كافٍ. أكد التجاوز صراحةً',
            409,
            'INSUFFICIENT_CREDITS',
        );
        const entry = await ledger(
            owner,
            sub,
            input.credits,
            input.credits > 0 ? 'addition' : 'manual_deduction',
            `manual:${input.idempotencyKey}`,
            input.reason,
            session,
        );
        await audit(owner, 'credits.adjust', 'Subscription', sub._id, session,
        {
            credits: input.credits,
            reason: input.reason,
        });
        return entry;
    });
}
