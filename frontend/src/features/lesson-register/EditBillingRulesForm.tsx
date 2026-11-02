import { useState } from 'react';
import { Modal } from '../../components/UI';
import { useAction } from '../../hooks/useData';
import { t as tr } from '../../i18n/translations';
import { send } from '../../services/api';
import type { RecordData } from '../../types/app-types';
import { BillingRuleFields, billingRulePayload, DEFAULT_BILLING_RULES, FormActions } from './RecordFields';

export function EditBillingRulesForm(
    { book, path, onClose }: { book: RecordData; path: string; onClose: () => void; },
)
{
    const [rules, setRules] = useState<RecordData>(
        book.notebook ? { ...book.notebook, price: book.notebook.price / 100 } : DEFAULT_BILLING_RULES,
    );
    const action = useAction();
    return (
        <Modal title={tr('نظام الدفع')} onClose={onClose}>
            <form
                className='book-form'
                onSubmit={async e =>
                {
                    e.preventDefault();
                    if (
                        await action.run(() =>
                            send(`/notebooks${path}/rules`, 'PUT', billingRulePayload(rules))
                        )
                    )
                    {
                        onClose();
                    }
                }}
            >
                <BillingRuleFields value={rules} onChange={setRules} />
                <p className='book-inline-note'>
                    {tr('تغيير النظام يطبق على الدورة القادمة. الدورة المفتوحة تحتفظ باتفاقها.')}
                </p>
                <FormActions busy={action.busy} onClose={onClose} />
            </form>
        </Modal>
    );
}
