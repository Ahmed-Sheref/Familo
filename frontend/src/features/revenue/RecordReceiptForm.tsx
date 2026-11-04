import { X } from 'lucide-react';
import { useState } from 'react';
import { DatePicker } from '../../components/DatePicker';
import { useAction } from '../../hooks/useData';
import { t as tr } from '../../i18n/translations';
import { send } from '../../services/api';
import type { RecordData } from '../../types/app-types';
import { labels, localInput, money, toISO } from '../../utils/format';
import { StudentAccount } from './student-account';

export function RecordReceiptForm(
    { account, currency, zone, onClose, onSaved }: {
        account: StudentAccount;
        currency: string;
        zone: string;
        onClose: () => void;
        onSaved: (receipt: RecordData) => void;
    },
)
{
    const action = useAction();
    const [amount, setAmount] = useState(String((account.due || account.total) / 100));
    const [initialReceiptDate] = useState(() => new Date().toISOString());
    const [receivedAt, setReceivedAt] = useState(() => localInput(initialReceiptDate, zone));
    const [method, setMethod] = useState('cash');
    const [notes, setNotes] = useState('');
    const [idempotencyKey] = useState(() => crypto.randomUUID());
    const cents = Math.round(Number(amount) * 100);
    const valid = Number.isSafeInteger(cents) && cents > 0 && cents <= account.total;
    const outstanding = [...account.invoices].filter(i => !i.collectionPaused && i.outstandingAmount > 0)
        .sort((a, b) =>
            a.dueDate.localeCompare(b.dueDate) || a.invoiceDate.localeCompare(b.invoiceDate)
            || a._id.localeCompare(b._id)
        );
    return (
        <form
            className='inline-collection-payment'
            aria-label={tr('تسجيل دفعة للطالب')}
            onSubmit={async e =>
            {
                e.preventDefault();
                if (!valid || action.busy)
                {
                    return;
                }
                let rest = cents;
                const allocations: { invoice: string; amount: number; }[] = [];
                for (const invoice of outstanding)
                {
                    if (rest <= 0)
                    {
                        break;
                    }
                    const allocated = Math.min(rest, invoice.outstandingAmount);
                    allocations.push({ invoice: invoice._id, amount: allocated });
                    rest -= allocated;
                }
                let receipt: RecordData | undefined;
                if (
                    await action.run(async () =>
                    {
                        receipt =
                            (await send<RecordData>('/payments', 'POST',
                            {
                                student: account.student._id,
                                amount: cents,
                                paymentDate: receivedAt === localInput(initialReceiptDate, zone)
                                    ? initialReceiptDate
                                    : toISO(receivedAt, zone),
                                method,
                                idempotencyKey,
                                reference: '',
                                notes,
                                allocations,
                            })).data;
                    }, tr('تم تسجيل الدفعة وتحديث الحساب'))
                )
                {
                    if (receipt)
                    {
                        onSaved(receipt);
                    }
                    onClose();
                }
            }}
        >
            <div className='inline-payment-heading'>
                <h3>{tr('تسجيل دفعة')}</h3>
                <button type='button' aria-label={tr('إلغاء تسجيل الدفعة')} onClick={onClose}>
                    <X size={18} />
                </button>
            </div>
            <label className='book-field'>
                <span>{tr('المبلغ المستلم ({0})', { 0: currency })}</span>
                <input
                    autoFocus
                    aria-label={tr('المبلغ المستلم')}
                    type='number'
                    required
                    min='0.01'
                    step='0.01'
                    max={account.total / 100}
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                />
            </label>
            <details className='payment-extra'>
                <summary>{tr('تغيير تاريخ أو طريقة الدفع')}</summary>
                <div className='inline-payment-fields'>
                    <label className='book-field'>
                        <span>{tr('تاريخ الاستلام')}</span>
                        <DatePicker
                            aria-label={tr('تاريخ الاستلام')}
                            required
                            type='datetime-local'
                            value={receivedAt}
                            max={localInput(undefined, zone)}
                            onChange={setReceivedAt}
                        />
                    </label>
                    <label className='book-field'>
                        <span>{tr('طريقة الدفع')}</span>
                        <select
                            aria-label={tr('طريقة الدفع')}
                            value={method}
                            onChange={e => setMethod(e.target.value)}
                        >
                            {['cash', 'bank_transfer', 'instapay', 'wallet', 'other'].map(value => (
                                <option value={value} key={value}>{labels[value]}</option>
                            ))}
                        </select>
                    </label>
                </div>
            </details>
            <details className='inline-payment-notes'>
                <summary>{tr('إضافة ملاحظة (اختياري)')}</summary>
                <textarea
                    aria-label={tr('ملاحظة الدفعة')}
                    rows={2}
                    maxLength={5000}
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                />
            </details>
            <div className='inline-payment-preview' aria-live='polite'>
                <span>{tr('المتبقي بعد الدفعة')}</span>
                <strong>{money(valid ? account.total - cents : account.total, currency)}</strong>
            </div>
            <p className='book-inline-note'>{tr('الدفعة تسدّد أقدم مستحقات الطالب أولًا.')}</p>
            <div className='book-form-actions'>
                <button className='btn primary' disabled={!valid || action.busy}>
                    {action.busy ? tr('جارٍ الحفظ…') : tr('تأكيد استلام الدفعة')}
                </button>
                <button className='btn secondary' type='button' onClick={onClose}>{tr('إلغاء')}</button>
            </div>
        </form>
    );
}
