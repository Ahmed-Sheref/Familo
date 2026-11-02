import type { RecordData } from '../../types/app-types';
import { refId } from '../../utils/format';

export function accountEvents(invoices: RecordData[], payments: RecordData[])
{
    const paid = new Map<string, number>();
    const invoiceIndex = new Map(invoices.map(i => [i._id, i]));
    const paymentEvents = [...payments].sort((a, b) =>
        a.paymentDate.localeCompare(b.paymentDate) || a._id.localeCompare(b._id)
    ).map(payment =>
    {
        let remaining = 0;
        for (const allocation of payment.allocations)
        {
            const id = refId(allocation.invoice);
            const total = (paid.get(id) ?? 0) + (payment.reversedAt ? 0 : allocation.amount);
            paid.set(id, total);
            remaining += Math.max(0, (invoiceIndex.get(id)?.finalAmount ?? 0) - total);
        }
        return { kind: 'payment', record: payment, at: payment.paymentDate, remaining };
    });
    return [
        ...invoices.map(invoice => (
            {
                kind: 'invoice',
                record: invoice,
                at: invoice.invoiceDate,
                remaining: undefined as number | undefined,
            }
        )),
        ...paymentEvents,
    ].sort((a, b) => b.at.localeCompare(a.at) || b.record._id.localeCompare(a.record._id));
}
