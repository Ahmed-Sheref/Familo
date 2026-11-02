import { Wallet } from 'lucide-react';
import { useState } from 'react';
import { Modal } from '../../components/UI';
import { useAction, useSettings } from '../../hooks/useData';
import { t as tr } from '../../i18n/translations';
import { send } from '../../services/api';
import type { RecordData } from '../../types/app-types';
import { money, refId } from '../../utils/format';
import { FormActions, RecordField } from './RecordFields';

export function RecordCyclePaymentForm({ invoice, onClose }: { invoice: RecordData; onClose: () => void; })
{
    const action = useAction();
    const { data: config } = useSettings();
    const [amount, setAmount] = useState(String(invoice.outstandingAmount / 100));
    const [method, setMethod] = useState('cash');
    const [idempotencyKey] = useState(() => crypto.randomUUID());
    const [paymentDate] = useState(() => new Date().toISOString());
    return (
        <Modal title={tr('استلمت دفعة')} onClose={onClose}>
            <form
                className='book-form'
                onSubmit={async e =>
                {
                    e.preventDefault();
                    const cents = Math.round(Number(amount) * 100);
                    if (
                        await action.run(() =>
                            send('/payments', 'POST',
                            {
                                student: refId(invoice.student),
                                amount: cents,
                                method,
                                paymentDate,
                                idempotencyKey,
                                reference: '',
                                notes: '',
                                allocations: [{ invoice: invoice._id, amount: cents }],
                            })
                        )
                    )
                    {
                        onClose();
                    }
                }}
            >
                <div className='payment-student'>
                    <Wallet size={25} />
                    <div>
                        <strong>{invoice.student?.fullName}</strong>
                        <p>{tr('المتبقي عليه')}: {money(invoice.outstandingAmount, config?.currency)}</p>
                    </div>
                </div>
                <RecordField label='المبلغ اللي استلمته بالريال'>
                    <input
                        type='number'
                        required
                        min='0.01'
                        max={invoice.outstandingAmount / 100}
                        step='0.01'
                        value={amount}
                        onChange={e => setAmount(e.target.value)}
                    />
                </RecordField>
                <RecordField label='طريقة الدفع'>
                    <select value={method} onChange={e => setMethod(e.target.value)}>
                        {[['cash', 'نقدي'], ['instapay', 'إنستاباي'], ['wallet', 'محفظة إلكترونية'], [
                            'bank_transfer',
                            'تحويل بنكي',
                        ]].map(([value, label]) => <option key={value} value={value}>{tr(label)}</option>)}
                    </select>
                </RecordField>
                <p className='book-inline-note'>
                    {tr('لو استلمت جزء من المبلغ، الباقي هيفضل ظاهر لحد ما يتسدّد.')}
                </p>
                <FormActions busy={action.busy} onClose={onClose} label='تأكيد استلام الدفعة' />
            </form>
        </Modal>
    );
}
