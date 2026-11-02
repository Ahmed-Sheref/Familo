import { zodResolver } from '@hookform/resolvers/zod';
import { CircleDollarSign, Plus, Receipt, Trash2, Wallet } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { DatePicker } from '../components/DatePicker';
import { Badge, ErrorState, Modal, PageHeader, Pagination, Table, Tabs } from '../components/UI';
import { useAction, useAll, useList, useSettings } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
import { send } from '../services/api';
import type { RecordData } from '../types/app-types';
import { date, labels, localInput, money, refId, toISO } from '../utils/format';
import { invoiceLabel } from '../utils/invoice-label';
export function Payments()
{
    useLanguage();
    const [params, setParams] = useSearchParams();
    const [tab, setTab] = useState('payments');
    const [student, setStudent] = useState(params.get('student') ?? '');
    const [status, setStatus] = useState('');
    const [create, setCreate] = useState(params.get('new') === '1');
    const [invoice, setInvoice] = useState<RecordData>();
    const list = useList(tab, { student, ...(tab === 'invoices' ? { status } : {}) });
    const invoices = useAll('invoices', { student });
    const students = useAll('students');
    const { data: config } = useSettings();
    const total = invoices.data?.reduce((s, i) => s + i.finalAmount, 0) ?? 0;
    const paid = invoices.data?.reduce((s, i) => s + i.paidAmount, 0) ?? 0;
    return (
        <>
            <PageHeader
                title={tr('المدفوعات والفواتير')}
                subtitle={tr('من سعر الاشتراك إلى آخر دفعة. حسابات واضحة دائماً.')}
                actions={
                    <button className='btn primary' onClick={() => setCreate(true)}>
                        <Plus size={18} />
                        {tr('تسجيل دفعة')}
                    </button>
                }
            />
            <div className='stat-grid three'>
                {[
                    { title: tr('إجمالي الفواتير'), amount: total, icon: Receipt },
                    { title: tr('المبلغ المسدد للفواتير'), amount: paid, icon: CircleDollarSign },
                    { title: tr('المبالغ المستحقة'), amount: total - paid, icon: Wallet },
                ].map((s) => (
                    <div className='stat-card' key={s.title}>
                        <div className='stat-top'>
                            <span>{s.title}</span>
                            <s.icon size={21} className='muted' />
                        </div>
                        <strong className='stat-value'>
                            {invoices.isPending ? '…' : money(s.amount, config?.currency)}
                        </strong>
                    </div>
                ))}
            </div>
            {invoices.error && <ErrorState error={invoices.error} retry={invoices.refetch} />}
            <Tabs
                tabs={[
                    { id: 'payments', label: tr('المدفوعات') },
                    { id: 'invoices', label: tr('الفواتير') },
                ]}
                active={tab}
                onChange={(v) =>
                {
                    setTab(v);
                    list.setPage(1);
                }}
            />
            <section className='panel'>
                <div className='toolbar'>
                    <h2>{tab === 'payments' ? tr('سجل المدفوعات') : tr('الفواتير المستحقة والمسددّة')}</h2>
                    <select
                        aria-label={tr('الطالب')}
                        value={student}
                        onChange={(e) =>
                        {
                            setStudent(e.target.value);
                            list.setPage(1);
                        }}
                    >
                        <option value=''>{tr('كل الطلاب')}</option>
                        {students.data?.map((s) => (
                            <option value={s._id} key={s._id}>
                                {s.fullName}
                            </option>
                        ))}
                    </select>
                    {tab === 'invoices' && (
                        <select
                            aria-label={tr('حالة الفاتورة')}
                            value={status}
                            onChange={(e) =>
                            {
                                setStatus(e.target.value);
                                list.setPage(1);
                            }}
                        >
                            <option value=''>{tr('كل الحالات')}</option>
                            {['unpaid', 'partial', 'paid'].map((s) => (
                                <option value={s} key={s}>
                                    {labels[s]}
                                </option>
                            ))}
                        </select>
                    )}
                </div>
                {tab === 'payments'
                    ? (
                        <Table
                            rows={list.rows}
                            loading={list.isPending}
                            error={list.error}
                            columns={[
                                {
                                    label: tr('الطالب'),
                                    render: (p) => (
                                        <Link className='text-link' to={`/students/${refId(p.student)}`}>
                                            {p.student?.fullName}
                                        </Link>
                                    ),
                                },
                                {
                                    label: tr('التاريخ'),
                                    render: (p) => date(p.paymentDate, config?.timezone),
                                },
                                {
                                    label: tr('المبلغ'),
                                    render: (p) => (
                                        <strong className='text-teal'>
                                            {money(p.amount, config?.currency)}
                                        </strong>
                                    ),
                                },
                                { label: tr('طريقة الدفع'), render: (p) => labels[p.method] },
                                { label: tr('المرجع'), render: (p) => p.reference || '—' },
                                {
                                    label: tr('التوزيع على الفواتير'),
                                    render: (p) => (
                                        <div>
                                            {p.allocations.map((a: any) => (
                                                <div key={refId(a.invoice)} className='cell-small'>
                                                    {invoiceLabel(a.invoice, config?.timezone)} ·{' '}
                                                    {money(a.amount, config?.currency)}
                                                </div>
                                            ))}
                                        </div>
                                    ),
                                },
                                { label: tr('ملاحظات'), render: (p) => p.notes || '—' },
                            ]}
                        />
                    )
                    : (
                        <Table
                            rows={list.rows}
                            loading={list.isPending}
                            error={list.error}
                            columns={[
                                {
                                    label: tr('الفاتورة / الطالب'),
                                    render: (i) => (
                                        <button
                                            className='table-link'
                                            onClick={() => setInvoice(i)}
                                        >
                                            <strong>{i.student?.fullName}</strong>
                                            <small className='cell-small'>
                                                {invoiceLabel(i, config?.timezone)}
                                            </small>
                                        </button>
                                    ),
                                },
                                {
                                    label: tr('الاستحقاق'),
                                    render: (i) => (
                                        <>
                                            <span>{date(i.dueDate, config?.timezone)}</span>
                                            {i.outstandingAmount > 0 && new Date(i.dueDate) < new Date() && (
                                                <small className='cell-small text-warning'>
                                                    {tr('متأخرة')}
                                                </small>
                                            )}
                                        </>
                                    ),
                                },
                                {
                                    label: tr('السعر الأصلي'),
                                    render: (i) => money(i.originalAmount, config?.currency),
                                },
                                { label: tr('الخصم'), render: (i) => money(i.discount, config?.currency) },
                                {
                                    label: tr('قيمة الفاتورة'),
                                    render: (i) => money(i.finalAmount, config?.currency),
                                },
                                {
                                    label: tr('المسدد'),
                                    render: (i) => (
                                        <strong className='text-teal'>
                                            {money(i.paidAmount, config?.currency)}
                                        </strong>
                                    ),
                                },
                                {
                                    label: tr('المستحق'),
                                    render: (i) => money(i.outstandingAmount, config?.currency),
                                },
                                { label: tr('الحالة'), render: (i) => <Badge value={i.status} /> },
                            ]}
                        />
                    )}
                <Pagination page={list.page} meta={list.meta} onChange={list.setPage} />
            </section>
            {create && (
                <PaymentForm
                    student={student}
                    onClose={() =>
                    {
                        setCreate(false);
                        if (params.has('new'))
                        {
                            params.delete('new');
                            setParams(params);
                        }
                    }}
                />
            )}
            {invoice && <InvoiceDetails invoice={invoice} onClose={() => setInvoice(undefined)} />}
        </>
    );
}
const paymentFormSchema = z.object(
    {
        student: z.string().min(1, 'اختر الطالب'),
        paymentDate: z.string().min(1),
        method: z.enum(['cash', 'bank_transfer', 'instapay', 'wallet', 'other']),
        reference: z.string().max(200),
        notes: z.string().max(5000),
        allocations: z
            .array(
                z.object(
                    {
                        invoice: z.string().min(1, 'اختر الفاتورة'),
                        amount: z.number().min(0.01, 'أدخل مبلغاً موجباً'),
                    },
                ),
            )
            .min(1),
    },
);
type PaymentInput = z.infer<typeof paymentFormSchema>;
function PaymentForm({ student, onClose }: { student?: string; onClose: () => void; })
{
    useLanguage();
    const students = useAll('students');
    const { data: config } = useSettings();
    const { run } = useAction();
    const [key] = useState(crypto.randomUUID());
    const form = useForm<PaymentInput>(
        {
            resolver: zodResolver(paymentFormSchema),
            defaultValues:
            {
                student: student ?? '',
                paymentDate: localInput(undefined, config?.timezone),
                method: 'cash',
                reference: '',
                notes: '',
                allocations: [{ invoice: '', amount: 0 }],
            },
        },
    );
    const allocations = useFieldArray({ control: form.control, name: 'allocations' });
    const selected = form.watch('student');
    const invoices = useAll('invoices', { student: selected }, !!selected);
    const values = form.watch('allocations');
    const eligible = invoices.data?.filter((i) => i.outstandingAmount > 0) ?? [];
    return (
        <Modal title={tr('تسجيل دفعة جديدة')} onClose={onClose}>
            <form
                noValidate
                onSubmit={form.handleSubmit(async (v) =>
                {
                    const success = await run(() =>
                        send('/payments', 'POST',
                        {
                            ...v,
                            paymentDate: toISO(v.paymentDate, config?.timezone),
                            amount: v.allocations.reduce((s, a) => s + Math.round(a.amount * 100), 0),
                            allocations: v.allocations.map((a) => (
                                { invoice: a.invoice, amount: Math.round(a.amount * 100) }
                            )),
                            idempotencyKey: key,
                        })
                    );
                    if (success)
                    {
                        onClose();
                    }
                })}
            >
                <div className='form-grid'>
                    <label className='field full'>
                        <span>{tr('الطالب')}</span>
                        <select
                            aria-label={tr('الطالب')}
                            {...form.register('student',
                            {
                                onChange: () => form.setValue('allocations', [{ invoice: '', amount: 0 }]),
                            })}
                        >
                            <option value=''>{tr('اختر الطالب…')}</option>
                            {students.data?.map((s) => (
                                <option key={s._id} value={s._id}>
                                    {s.fullName}
                                </option>
                            ))}
                        </select>
                        <small className='field-error'>{form.formState.errors.student?.message}</small>
                    </label>
                    <label className='field'>
                        <span>{tr('موعد الدفع')}</span>
                        <DatePicker
                            aria-label={tr('موعد الدفع')}
                            type='datetime-local'
                            value={form.watch('paymentDate')}
                            onChange={value => form.setValue('paymentDate', value, { shouldDirty: true })}
                        />
                    </label>
                    <label className='field'>
                        <span>{tr('طريقة الدفع')}</span>
                        <select aria-label={tr('طريقة الدفع')} {...form.register('method')}>
                            {['cash', 'bank_transfer', 'instapay', 'wallet', 'other'].map((m) => (
                                <option key={m} value={m}>
                                    {labels[m]}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className='field full'>
                        <span>{tr('رقم المرجع (اختياري)')}</span>
                        <input {...form.register('reference')} />
                    </label>
                </div>
                <div className='allocation-heading'>
                    <h3>{tr('توزيع الدفعة على الفواتير')}</h3>
                    <button
                        type='button'
                        className='text-link'
                        onClick={() => allocations.append({ invoice: '', amount: 0 })}
                    >
                        <Plus size={15} />
                        {tr('فاتورة أخرى')}
                    </button>
                </div>
                {invoices.error && <ErrorState error={invoices.error} retry={invoices.refetch} />}
                {selected && !invoices.isPending && !eligible.length && (
                    <div className='info-strip'>
                        {tr('لا توجد فواتير مستحقة لهذا الطالب. أنشئ اشتراكاً أولاً عند الحاجة.')}
                    </div>
                )}
                {allocations.fields.map((field, i) => (
                    <div className='allocation-row' key={field.id}>
                        <label className='field'>
                            <span>{tr('الفاتورة')}</span>
                            <select
                                aria-label={tr('الفاتورة')}
                                {...form.register(`allocations.${i}.invoice`)}
                            >
                                <option value=''>{tr('اختر الفاتورة…')}</option>
                                {eligible.map((invoice) => (
                                    <option value={invoice._id} key={invoice._id}>
                                        {invoiceLabel(invoice, config?.timezone)} {tr('· مستحق')}{' '}
                                        {money(invoice.outstandingAmount, config?.currency)}
                                    </option>
                                ))}
                            </select>
                            <small className='field-error'>
                                {form.formState.errors.allocations?.[i]?.invoice?.message}
                            </small>
                        </label>
                        <label className='field allocation-amount'>
                            <span>{tr('المبلغ (')}{config?.currency ?? 'SAR'})</span>
                            <input
                                type='number'
                                step='0.01'
                                min='0.01'
                                {...form.register(`allocations.${i}.amount`, { valueAsNumber: true })}
                            />
                            <small className='field-error'>
                                {form.formState.errors.allocations?.[i]?.amount?.message}
                            </small>
                        </label>
                        <button
                            type='button'
                            className='icon-button danger'
                            disabled={allocations.fields.length === 1}
                            aria-label={tr('حذف توزيع الفاتورة')}
                            onClick={() => allocations.remove(i)}
                        >
                            <Trash2 size={17} />
                        </button>
                    </div>
                ))}
                <label className='field'>
                    <span>{tr('ملاحظات')}</span>
                    <textarea rows={2} {...form.register('notes')} />
                </label>
                <div className='payment-total'>
                    <span>{tr('إجمالي الدفعة')}</span>
                    <strong>
                        {money(
                            values.reduce((s, a) => s + Math.round(Number(a.amount || 0) * 100), 0),
                            config?.currency,
                        )}
                    </strong>
                </div>
                <div className='modal-footer'>
                    <button className='btn primary' disabled={form.formState.isSubmitting}>
                        {tr('تأكيد استلام الدفعة')}
                    </button>
                    <button type='button' className='btn secondary' onClick={onClose}>
                        {tr('إلغاء')}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
function InvoiceDetails({ invoice, onClose }: { invoice: RecordData; onClose: () => void; })
{
    useLanguage();
    const payments = useAll('payments', { student: refId(invoice.student) });
    const { data: config } = useSettings();
    return (
        <Modal title={tr('تفاصيل الفاتورة')} onClose={onClose} wide>
            <div className='padded'>
                <h2>{invoice.student?.fullName}</h2>
                <div className='detail-grid'>
                    {[
                        [tr('السعر الأصلي'), invoice.originalAmount],
                        [tr('الخصم'), invoice.discount],
                        [tr('قيمة الفاتورة'), invoice.finalAmount],
                        [tr('المسدد'), invoice.paidAmount],
                        [tr('المستحق'), invoice.outstandingAmount],
                    ].map(([title, value]) => (
                        <div key={title}>
                            <span>{title}</span>
                            <strong>{money(Number(value), config?.currency)}</strong>
                        </div>
                    ))}
                </div>
            </div>
            <Table
                rows={payments.data?.filter((p) =>
                    p.allocations.some((a: any) => refId(a.invoice) === invoice._id)
                ) ?? []}
                loading={payments.isPending}
                error={payments.error}
                columns={[
                    { label: tr('الدفعة'), render: (p) => date(p.paymentDate, config?.timezone, true) },
                    {
                        label: tr('المخصص للفاتورة'),
                        render: (p) =>
                            money(
                                p.allocations.find((a: any) => refId(a.invoice) === invoice._id)?.amount,
                                config?.currency,
                            ),
                    },
                    { label: tr('الطريقة'), render: (p) => labels[p.method] },
                    { label: tr('المرجع'), render: (p) => p.reference || '—' },
                ]}
            />
        </Modal>
    );
}
