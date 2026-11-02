import { z } from 'zod';
import { Invoice } from '../models/invoice.model.js';
import { PaymentReversal } from '../models/payment-reversal.model.js';
import { Payment } from '../models/payment.model.js';
import { Student } from '../models/student.model.js';
import { Subscription } from '../models/subscription.model.js';
import { assert } from '../utils/errors.js';
import { transaction } from '../utils/transaction.js';
import type { paymentSchema } from '../validators/request-schemas.js';
import { audit, owned } from './workspace-access.js';
export async function createPayment(owner: string, input: z.infer<typeof paymentSchema>)
{
    return transaction(async (session) =>
    {
        const existing = await Payment.findOne({ owner, idempotencyKey: input.idempotencyKey }).session(
            session,
        );
        if (existing)
        {
            assert(
                existing.amount === input.amount
                    && String(existing.student) === input.student
                    && existing.method === input.method
                    && existing.paymentDate.toISOString() === new Date(input.paymentDate).toISOString()
                    && existing.reference === input.reference
                    && existing.notes === input.notes
                    && JSON.stringify(
                            existing.allocations.map((a: any) => (
                                { invoice: String(a.invoice), amount: a.amount }
                            )),
                        ) === JSON.stringify(input.allocations),
                'مفتاح الدفع مستخدم لعملية مختلفة',
                409,
            );
            return existing;
        }
        await owned(Student, owner, input.student, session);
        assert(
            new Set(input.allocations.map((a) => a.invoice)).size === input.allocations.length,
            'تكرار الفاتورة في التوزيعات غير مسموح',
        );
        for (const allocation of input.allocations)
        {
            const invoice = await owned(Invoice, owner, allocation.invoice, session);
            assert(
                invoice.status !== 'void' && !invoice.collectionPaused,
                'الدورة لم تكتمل بعد؛ راجع الحضور أولاً',
                409,
            );
            assert(String(invoice.student) === input.student, 'الفاتورة لا تخص الطالب');
            assert(
                invoice.outstandingAmount >= allocation.amount,
                'المبلغ يتجاوز المستحق على الفاتورة',
                409,
            );
            invoice.paidAmount += allocation.amount;
            invoice.outstandingAmount = invoice.finalAmount - invoice.paidAmount;
            invoice.status = invoice.outstandingAmount === 0 ? 'paid' : 'partial';
            await invoice.save({ session });
        }
        const [payment] = await Payment.create([{ owner, ...input, createdBy: owner }], { session });
        await audit(owner, 'payment.create', 'Payment', payment._id, session, { amount: payment.amount });
        return payment;
    });
}
export const reversalInput = z.object(
    { reason: z.string().trim().min(3).max(500), idempotencyKey: z.string().uuid() },
).strict();
export async function reversePayment(owner: string, paymentId: string, input: z.infer<typeof reversalInput>)
{
    return transaction(async session =>
    {
        const payment = await owned(Payment, owner, paymentId, session);
        const previous = await PaymentReversal.findOne({ owner, idempotencyKey: input.idempotencyKey })
            .session(session);
        if (previous)
        {
            assert(
                String(previous.payment) === paymentId && previous.reason === input.reason,
                'مفتاح التصحيح مستخدم لعملية أخرى',
                409,
            );
            return previous;
        }
        assert(!payment.reversedAt, 'تم إلغاء الدفعة بالفعل', 409);
        for (const allocation of payment.allocations)
        {
            const invoice = await owned(Invoice, owner, String(allocation.invoice), session);
            assert(invoice.paidAmount >= allocation.amount, 'الحساب تغير؛ حدّث الصفحة', 409);
            invoice.paidAmount -= allocation.amount;
            const sub = await owned(Subscription, owner, String(invoice.subscription), session);
            if (
                invoice.collectionPaused && invoice.paidAmount === 0 && sub.quota !== null && !sub.cycleClosed
            )
            {
                invoice.discount = invoice.originalAmount;
                invoice.finalAmount = 0;
                invoice.collectionPaused = false;
            }
            invoice.outstandingAmount = invoice.finalAmount - invoice.paidAmount;
            invoice.status = invoice.finalAmount === 0
                ? 'void'
                : invoice.outstandingAmount === 0
                ? 'paid'
                : invoice.paidAmount > 0
                ? 'partial'
                : 'unpaid';
            await invoice.save({ session });
        }
        payment.reversedAt = new Date();
        payment.reversalReason = input.reason;
        await payment.save({ session });
        const [reversal] = await PaymentReversal.create([
            { owner, payment: paymentId, student: payment.student, ...input },
        ], { session });
        await audit(owner, 'payment.reverse', 'Payment', paymentId, session,
        {
            reason: input.reason,
            amount: payment.amount,
        });
        return reversal;
    });
}
