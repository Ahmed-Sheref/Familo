import { Enrollment } from '../models/enrollment.model.js';
import { Invoice } from '../models/invoice.model.js';
import { Student } from '../models/student.model.js';
import { SubscriptionPlan } from '../models/subscription-plan.model.js';
import { Subscription } from '../models/subscription.model.js';
import { assert } from '../utils/errors.js';
import { transaction } from '../utils/transaction.js';
import type { SubscriptionInput } from '../validators/request-schemas.js';
import { creditBalance, ledger, lockSubscription } from './lesson-credits.service.js';
import { audit, owned, settings } from './workspace-access.js';
export async function createSubscription(owner: string, input: SubscriptionInput)
{
    return transaction(async (session) =>
    {
        const enrollment = await Enrollment.findOneAndUpdate(
            { _id: input.enrollment, owner, status: 'active' },
            { $inc: { revision: 1 } },
            { new: true, session },
        );
        assert(enrollment, 'اختر تسجيلاً نشطاً للطالب', 404);
        assert(!enrollment.notebook, 'نظام الدفع لهذا الطالب يُدار من الدفتر', 409);
        const student = await owned(Student, owner, String(enrollment.student), session);
        assert(student.status === 'active', 'الطالب غير نشط');
        if (input.plan)
        {
            await owned(SubscriptionPlan, owner, input.plan, session);
        }
        const overlap = await Subscription.exists(
            {
                owner,
                enrollment: input.enrollment,
                status: 'active',
                startsAt: { $lte: new Date(input.endsAt) },
                endsAt: { $gte: new Date(input.startsAt) },
            },
        ).session(session);
        assert(!overlap, 'يوجد اشتراك متداخل لنفس التسجيل', 409);
        let previous: any;
        if (input.previousSubscription)
        {
            previous = await lockSubscription(owner, input.previousSubscription, session);
            assert(
                String(previous.enrollment) === input.enrollment && previous.status === 'active',
                'الاشتراك السابق لا يطابق التسجيل',
            );
            assert(
                previous.endsAt < new Date(input.startsAt),
                'التجديد يجب أن يبدأ بعد انتهاء الفترة السابقة',
            );
            assert(
                !(await Subscription.exists({ owner, previousSubscription: previous._id }).session(
                    session,
                )),
                'تم تجديد هذا الاشتراك بالفعل',
                409,
            );
        }
        const [sub] = await Subscription.create(
            [
                { ...input, discount: undefined, dueDate: undefined, owner, student: enrollment.student },
            ].map(({ discount: _d, dueDate: _due, ...v }) => v),
            { session },
        );
        await ledger(
            owner,
            sub,
            input.quota ?? 0,
            'initial',
            `initial:${sub._id}`,
            input.quota === null ? 'بداية اشتراك فصل غير محدود' : 'رصيد بداية الاشتراك',
            session,
        );
        const config = await settings(owner, session);
        if (
            previous
            && config.carryover
            && previous.type === 'monthly'
            && sub.type === 'monthly'
            && previous.quota !== null
        )
        {
            const remaining = Math.max(0, await creditBalance(String(previous._id), session));
            if (remaining > 0)
            {
                await ledger(
                    owner,
                    previous,
                    -remaining,
                    'adjustment',
                    `carry-out:${sub._id}`,
                    'ترحيل الرصيد إلى الاشتراك المجدد',
                    session,
                );
                await ledger(
                    owner,
                    sub,
                    remaining,
                    'adjustment',
                    `carry-in:${sub._id}`,
                    'رصيد مرحّل من الفترة السابقة',
                    session,
                );
            }
        }
        const finalAmount = input.price - input.discount;
        await Invoice.create(
            [
                {
                    owner,
                    student: enrollment.student,
                    subscription: sub._id,
                    dueDate: input.dueDate ?? input.startsAt,
                    originalAmount: input.price,
                    discount: input.discount,
                    finalAmount,
                    paidAmount: 0,
                    outstandingAmount: finalAmount,
                    status: finalAmount === 0 ? 'paid' : 'unpaid',
                },
            ],
            { session },
        );
        await audit(
            owner,
            previous ? 'subscription.renew' : 'subscription.create',
            'Subscription',
            sub._id,
            session,
        );
        return sub;
    });
}
