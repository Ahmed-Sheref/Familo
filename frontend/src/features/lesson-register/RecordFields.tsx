import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode, useId } from 'react';
import { DatePicker } from '../../components/DatePicker';
import { t as tr } from '../../i18n/translations';
import type { RecordData } from '../../types/app-types';
import { money, number, toISO } from '../../utils/format';
import { DEFAULT_TIMEZONE } from '../../utils/timezone';

export function RecordField({ label, children }: { label: string; children: ReactNode; })
{
    const fieldId = useId();
    return (
        <div className='book-field'>
            <label htmlFor={fieldId}>{tr(label)}</label>
            {Children.map(children, child =>
                isValidElement(child)
                    && (child.type === DatePicker
                        || ['input', 'select', 'textarea'].includes(String(child.type)))
                    ? cloneElement(child as ReactElement<{ id?: string; }>, { id: fieldId })
                    : child)}
        </div>
    );
}

export function BillingRuleFields(
    { value, onChange }: { value: RecordData; onChange: (value: RecordData) => void; },
)
{
    return (
        <div className='book-rules-fields'>
            <RecordField label='نظام الحساب'>
                <select value={value.mode} onChange={e => onChange({ ...value, mode: e.target.value })}>
                    <option value='lessons'>{tr('كل عدد حصص')}</option>
                    <option value='term'>{tr('بالترم')}</option>
                </select>
            </RecordField>
            <div className='book-two-fields'>
                {value.mode === 'lessons'
                    ? (
                        <RecordField label='الدفع بعد كام حصة؟'>
                            <input
                                type='number'
                                min='1'
                                max='1000'
                                required
                                value={value.quota}
                                onChange={e => onChange({ ...value, quota: e.target.value })}
                            />
                        </RecordField>
                    )
                    : (
                        <RecordField label='آخر يوم في الترم'>
                            <DatePicker
                                type='date'
                                required
                                value={value.termEndsAt?.slice(0, 10) ?? ''}
                                onChange={next => onChange({ ...value, termEndsAt: next })}
                            />
                        </RecordField>
                    )}
                <RecordField label={value.mode === 'lessons' ? 'مبلغ الدورة بالريال' : 'مبلغ الترم بالريال'}>
                    <input
                        type='number'
                        required
                        min='0.01'
                        step='0.01'
                        max='10000000'
                        value={value.price}
                        onChange={e => onChange({ ...value, price: e.target.value })}
                    />
                </RecordField>
            </div>
            {value.mode === 'term' && (
                <RecordField label='اسم الترم'>
                    <input
                        value={value.termName ?? ''}
                        maxLength={200}
                        onChange={e => onChange({ ...value, termName: e.target.value })}
                    />
                </RecordField>
            )}
            <p className='book-inline-note'>
                {value.mode === 'lessons'
                    ? tr('الدفع بعد اكتمال عدد الحصص.')
                    : tr('حصص الترم بدون حد. موعد التحصيل آخر يوم في الترم.')}
            </p>
        </div>
    );
}

export function billingRulePayload(rules: RecordData)
{
    return (
        {
            mode: rules.mode,
            quota: Number(rules.quota),
            price: Math.round(Number(rules.price) * 100),
            termName: rules.termName || '',
            ...(rules.mode === 'term'
                ? { termEndsAt: toISO(rules.termEndsAt.slice(0, 10), DEFAULT_TIMEZONE, true) }
                : {}),
        }
    );
}

export function FormActions(
    { busy, onClose, label = 'حفظ' }: { busy: boolean; onClose: () => void; label?: string; },
)
{
    return (
        <div className='book-form-actions'>
            <button className='btn primary' disabled={busy}>{busy ? tr('جارٍ الحفظ…') : tr(label)}</button>
            <button type='button' className='btn secondary' onClick={onClose}>{tr('إلغاء')}</button>
        </div>
    );
}

export const DEFAULT_BILLING_RULES = { _id: '', mode: 'lessons', quota: 4, price: '', termName: '' };

export function formatBillingRule(rule?: RecordData | null)
{
    if (!rule)
    {
        return tr('حدد نظام الحصص أولًا');
    }
    return rule.mode === 'term'
        ? tr('ترم · {0}', { 0: money(rule.price) })
        : tr('{0} كل {1} حصص', { 0: money(rule.price), 1: number(rule.quota) });
}
