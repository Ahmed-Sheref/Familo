import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { StudentFollowUp } from '../../components/StudentFollowUp';
import { ErrorState, Spinner } from '../../components/UI';
import { useAll } from '../../hooks/useData';
import { t as tr } from '../../i18n/translations';
import type { RecordData } from '../../types/app-types';
import { date, labels, money, refId } from '../../utils/format';

export function CycleDetails(
    { subscription, invoice, currency, zone }: {
        subscription: RecordData;
        invoice: RecordData;
        currency: string;
        zone: string;
    },
)
{
    const [open, setOpen] = useState(false);
    const attendance = useAll('attendance', { enrollment: refId(subscription.enrollment) }, open);
    const lessons = (attendance.data ?? []).filter(a =>
        refId(a.subscription) === subscription._id && a.session?.status !== 'cancelled'
    ).sort((a, b) => (a.session?.startsAt ?? '').localeCompare(b.session?.startsAt ?? ''));
    return (
        <div className='account-cycle-details'>
            <button className='account-details-toggle' aria-expanded={open} onClick={() => setOpen(!open)}>
                {tr('تفاصيل الدورة والحصص')}
                <ChevronDown size={15} />
            </button>
            {open && (
                <div className='cycle-details-body'>
                    <p>
                        {tr('مدفوع')}: {money(invoice.paidAmount, currency)} · {tr('المتبقي عليه')}:{' '}
                        {money(invoice.outstandingAmount, currency)}
                    </p>
                    {attendance.isPending
                        ? <Spinner />
                        : attendance.error
                        ? <ErrorState error={attendance.error} retry={attendance.refetch} />
                        : lessons.length
                        ? (
                            <ul>
                                {lessons.map(a => (
                                    <li key={a._id}>
                                        <span>{date(a.session?.startsAt, zone)}</span>
                                        <span>{labels[a.status]}</span>
                                        <small>{a.deduct ? tr('محسوبة') : tr('غير محسوبة')}</small>
                                    </li>
                                ))}
                            </ul>
                        )
                        : <p>{tr('لا توجد حصص مسجلة لهذه الدورة.')}</p>}
                    <StudentFollowUp student={invoice.student} cycle={subscription._id} zone={zone} />
                </div>
            )}
        </div>
    );
}
