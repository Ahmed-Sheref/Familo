import { Layers, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { CreditForm, SubscriptionForm } from '../components/DomainForms';
import { type Field, RecordForm } from '../components/RecordForm';
import { Badge, PageHeader, Pagination, Table, Tabs } from '../components/UI';
import { useAction, useList, useSettings } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
import { send } from '../services/api';
import type { RecordData } from '../types/app-types';
import { labels, money, number } from '../utils/format';
import { SubscriptionTable } from './Students';
export function Subscriptions()
{
    useLanguage();
    const [tab, setTab] = useState('subscriptions');
    const [type, setType] = useState('');
    const [create, setCreate] = useState(false);
    const [renew, setRenew] = useState<RecordData>();
    const [adjust, setAdjust] = useState<string>();
    const [plan, setPlan] = useState<RecordData | null | undefined>();
    const list = useList('subscriptions', { type });
    const plans = useList('subscription-plans');
    const { run } = useAction();
    const { data: config } = useSettings();
    const planFields: Field[] = [
        { name: 'name', label: tr('اسم الخطة'), required: true },
        {
            name: 'type',
            label: tr('نوع الاشتراك'),
            type: 'select',
            required: true,
            options: ['monthly', 'term'].map((v) => ({ value: v, label: labels[v] })),
        },
        {
            name: 'price',
            label: tr('السعر ({0})', { '0': config?.currency ?? 'SAR' }),
            type: 'number',
            step: '0.01',
            required: true,
        },
        {
            name: 'quota',
            label: tr('عدد الحصص'),
            type: 'number',
            min: 1,
            nullable: true,
            hint: tr('فارغ للفصل غير المحدود'),
        },
        { name: 'durationDays', label: tr('المدة بالأيام'), type: 'number', min: 1, required: true },
        { name: 'active', label: tr('خطة نشطة ومتاحة'), type: 'checkbox' },
    ];
    return (
        <>
            <PageHeader
                title={tr('الاشتراكات')}
                subtitle={tr('اشتراكات مرنة، ورصيد واضح ومستقل لكل طالب.')}
                actions={
                    <>
                        <button className='btn secondary' onClick={() => setPlan(null)}>
                            <Layers size={17} />
                            {tr('خطة جديدة')}
                        </button>
                        <button className='btn primary' onClick={() => setCreate(true)}>
                            <Plus size={18} />
                            {tr('اشتراك جديد')}
                        </button>
                    </>
                }
            />
            <div className='info-strip'>
                {tr('التجديد ينشئ فترة جديدة ويحفظ تاريخ الطالب. المدفوعات وأرصدة الحصص مستقلان.')}
            </div>
            <Tabs
                tabs={[
                    { id: 'subscriptions', label: tr('اشتراكات الطلاب') },
                    { id: 'plans', label: tr('خطط الاشتراك') },
                ]}
                active={tab}
                onChange={setTab}
            />
            <div className='panel'>
                {tab === 'subscriptions'
                    ? (
                        <>
                            <div className='toolbar'>
                                <h2>{tr('سجل الاشتراكات')}</h2>
                                <select
                                    aria-label={tr('نوع الاشتراك')}
                                    value={type}
                                    onChange={(e) =>
                                    {
                                        setType(e.target.value);
                                        list.setPage(1);
                                    }}
                                >
                                    <option value=''>{tr('كل الأنواع')}</option>
                                    <option value='monthly'>{tr('شهري')}</option>
                                    <option value='term'>{tr('فصل دراسي')}</option>
                                </select>
                            </div>
                            <SubscriptionTable
                                rows={list.rows}
                                loading={list.isPending}
                                error={list.error}
                                onRenew={setRenew}
                                onAdjust={(s) => setAdjust(s._id)}
                            />
                            <Pagination page={list.page} meta={list.meta} onChange={list.setPage} />
                        </>
                    )
                    : (
                        <>
                            <Table
                                rows={plans.rows}
                                loading={plans.isPending}
                                error={plans.error}
                                columns={[
                                    { label: tr('الخطة'), render: (p) => <strong>{p.name}</strong> },
                                    { label: tr('النوع'), render: (p) => labels[p.type] },
                                    {
                                        label: tr('الحصص'),
                                        render: (
                                            p,
                                        ) => (p.quota === null ? tr('غير محدودة') : number(p.quota)),
                                    },
                                    {
                                        label: tr('المدة'),
                                        render: (p) => tr('{0} يوم', { '0': number(p.durationDays) }),
                                    },
                                    { label: tr('السعر'), render: (p) => money(p.price, config?.currency) },
                                    {
                                        label: tr('الحالة'),
                                        render: (p) => <Badge value={p.active ? 'active' : 'inactive'} />,
                                    },
                                    {
                                        label: tr('تعديل'),
                                        render: (p) => (
                                            <button
                                                className='icon-button'
                                                aria-label={tr('تعديل خطة {0}', { '0': p.name })}
                                                onClick={() => setPlan(p)}
                                            >
                                                <Pencil size={16} />
                                            </button>
                                        ),
                                    },
                                ]}
                            />
                            <Pagination page={plans.page} meta={plans.meta} onChange={plans.setPage} />
                        </>
                    )}
            </div>
            {(create || renew) && (
                <SubscriptionForm
                    previous={renew}
                    onClose={() =>
                    {
                        setCreate(false);
                        setRenew(undefined);
                    }}
                />
            )}
            {adjust && <CreditForm subscription={adjust} onClose={() => setAdjust(undefined)} />}
            {plan !== undefined && (
                <RecordForm
                    title={plan ? tr('تعديل الخطة') : tr('إنشاء خطة اشتراك')}
                    fields={planFields}
                    defaults={
                    {
                        ...plan,
                        type: plan?.type ?? 'monthly',
                        quota: plan?.quota === null ? '' : (plan?.quota ?? 8),
                        price: (plan?.price ?? 0) / 100,
                        durationDays: plan?.durationDays ?? 30,
                        active: plan?.active ?? true,
                    }}
                    onClose={() => setPlan(undefined)}
                    onSave={(v) =>
                        run(() =>
                            send(
                                plan ? `/subscription-plans/${plan._id}` : '/subscription-plans',
                                plan ? 'PUT' : 'POST',
                                { ...v, price: Math.round(v.price * 100) },
                            )
                        )}
                />
            )}
        </>
    );
}
