import { ArrowLeft, ArrowRight, BookOpen, Check, CircleDollarSign, Receipt } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ReversePayment, StudentFollowUp } from '../../components/StudentFollowUp';
import { ErrorState, Spinner } from '../../components/UI';
import { useAll } from '../../hooks/useData';
import { getLanguage, t as tr } from '../../i18n/translations';
import type { RecordData } from '../../types/app-types';
import { date, labels, money, number, refId } from '../../utils/format';
import { accountEvents } from './account-timeline';
import { CycleDetails } from './CycleDetails';
import { RecordReceiptForm } from './RecordReceiptForm';
import { StudentAccount } from './student-account';

export function StudentAccountPanel(
    { account, currency, zone, onBack }: {
        account: StudentAccount;
        currency: string;
        zone: string;
        onBack: () => void;
    },
)
{
    const [receipt, setReceipt] = useState<RecordData>();
    const [collecting, setCollecting] = useState(false);
    const [reversing, setReversing] = useState<RecordData>();
    const payments = useAll('payments', { student: account.student._id });
    const subscriptions = useAll('subscriptions', { student: account.student._id });
    const groupNames = [...new Set(account.enrollments.map(e => e.group?.name ?? e.subject))];
    const subscriptionIndex = new Map((subscriptions.data ?? []).map(s => [s._id, s]));
    const events = accountEvents(account.invoices, payments.data ?? []);
    return (
        <>
            <button className='account-back' onClick={onBack}>
                {getLanguage() === 'ar' ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}
                {tr('الرجوع لقائمة الطلاب')}
            </button>
            <header className='account-person'>
                <span className='account-person-initial'>{account.student.fullName.slice(0, 1)}</span>
                <div>
                    <h2>{account.student.fullName}</h2>
                    <p>{groupNames.join(tr('، ')) || tr('طالب فردي')}</p>
                    {account.student.status === 'archived' && <small>{tr('مؤرشف')}</small>}
                </div>
                <Link to={`/students/${account.student._id}`} className='account-profile-link'>
                    {tr('بيانات الطالب')}
                </Link>
            </header>

            {reversing && <ReversePayment payment={reversing} onClose={() => setReversing(undefined)} />}
            {account.invoices.some(i => i.collectionPaused) && (
                <p className='book-inline-note'>
                    {tr('فيه دورة اتراجع حضورها بعد الدفع. الدفعة محفوظة والحصص الناقصة لسه للطالب، والتحصيل ينتظر اكتمال الدورة.')}
                </p>
            )}
            <section className='account-balance'>
                <div>
                    <span>{tr('المستحق الآن')}</span>
                    <strong className='account-due-amount'>{money(account.due, currency)}</strong>
                    <p>
                        {account.due > 0
                            ? tr('سجّل اللي استلمته، والباقي يفضل ظاهر لحد ما يتسدّد.')
                            : tr('مفيش مبالغ مطلوبة دلوقتي.')}
                    </p>
                    {account.future > 0 && (
                        <small>{tr('مبالغ تستحق لاحقًا')}: {money(account.future, currency)}</small>
                    )}
                </div>
                {account.total > 0 && !collecting && (
                    <button
                        className='btn primary'
                        onClick={() => setCollecting(true)}
                    >
                        <CircleDollarSign size={19} />
                        {tr('تسجيل دفعة')}
                    </button>
                )}
            </section>
            <div className='collection-due-lines'>
                {account.invoices.filter(invoice =>
                    !invoice.collectionPaused && invoice.outstandingAmount > 0
                    && new Date(invoice.dueDate).getTime() <= Date.now()
                ).map(invoice =>
                {
                    const sub = subscriptionIndex.get(refId(invoice.subscription));
                    return (
                        <div key={invoice._id}>
                            <p>
                                {sub?.quota != null
                                    ? tr('اكتملت دورة {0} حصص', { 0: number(sub.quota) })
                                    : tr('استحقاق دروس')} · {money(invoice.outstandingAmount, currency)}
                            </p>
                            {sub && (
                                <CycleDetails
                                    subscription={sub}
                                    invoice={invoice}
                                    currency={currency}
                                    zone={zone}
                                />
                            )}
                        </div>
                    );
                })}
            </div>
            {collecting && (
                <RecordReceiptForm
                    account={account}
                    currency={currency}
                    zone={zone}
                    onClose={() => setCollecting(false)}
                    onSaved={setReceipt}
                />
            )}
            {receipt && (
                <section className='collection-confirmation' role='status'>
                    <strong>{tr('تم استلام {0}', { 0: money(receipt.amount, currency) })}</strong>
                    <span>{date(receipt.paymentDate, zone)} · {labels[receipt.method]}</span>
                    <span>{tr('المتبقي على الطالب: {0}', { 0: money(account.total, currency) })}</span>
                </section>
            )}
            <section className='collection-next-cycle' aria-label={tr('حالة حصص الطالب')}>
                <h3>{tr('والحصص بعد الدفع؟')}</h3>
                <p>
                    {tr('الدفع يسدّد الفلوس فقط. الحصص القديمة محفوظة، والدورة التالية تبدأ تلقائيًا مع أول حضور بعد اكتمال الدورة الحالية.')}
                </p>
                {subscriptions.data?.filter(sub =>
                    sub.postpaid && sub.status === 'active' && !sub.cycleClosed && sub.quota !== null
                ).map(sub => (
                    <p key={sub._id}>
                        {tr('حضر {0} من {1} · متبقي {2} حصص',
                        {
                            0: number(sub.consumedCredits),
                            1: number(sub.quota),
                            2: number(Math.max(0, sub.remainingCredits)),
                        })}
                    </p>
                ))}
                <StudentFollowUp student={account.student} zone={zone} />
            </section>
            <details className='collection-history-disclosure'>
                <summary>{tr('الحصص والدفعات السابقة')}</summary>
                <section className='account-history'>
                    <div className='account-section-heading'>
                        <h3>{tr('سجل الحساب')}</h3>
                        <span>{tr('الاستحقاقات والدفعات، من الأحدث للأقدم')}</span>
                    </div>
                    {payments.isPending || subscriptions.isPending
                        ? <Spinner />
                        : payments.error || subscriptions.error
                        ? (
                            <ErrorState
                                error={payments.error || subscriptions.error}
                                retry={() =>
                                {
                                    void payments.refetch();
                                    void subscriptions.refetch();
                                }}
                            />
                        )
                        : events.length
                        ? (
                            <ol className='account-timeline'>
                                {events.map(event =>
                                {
                                    const invoice = event.kind === 'invoice' ? event.record : undefined;
                                    const sub = invoice
                                        ? subscriptionIndex.get(refId(invoice.subscription))
                                        : undefined;
                                    return (
                                        <li
                                            key={`${event.kind}:${event.record._id}`}
                                            className={`timeline-${event.kind}`}
                                        >
                                            <span className='timeline-symbol'>
                                                {invoice ? <Receipt size={19} /> : <Check size={19} />}
                                            </span>
                                            <div className='timeline-content'>
                                                <div className='timeline-heading'>
                                                    <strong>
                                                        {invoice
                                                            ? tr('استحقاق دورة')
                                                            : event.record.reversedAt
                                                            ? tr('دفعة أُلغي أثرها')
                                                            : tr('دفعة مستلمة')}
                                                    </strong>
                                                    <strong>
                                                        {money(
                                                            invoice
                                                                ? invoice.finalAmount
                                                                : event.record.amount,
                                                            currency,
                                                        )}
                                                    </strong>
                                                </div>
                                                <p>
                                                    {date(event.at, zone)}
                                                    {!invoice && ` · ${labels[event.record.method]}`}
                                                </p>
                                                {invoice
                                                    ? (
                                                        <>
                                                            <p className='timeline-reason'>
                                                                {invoice.collectionPaused
                                                                    ? tr('الدورة في انتظار اكتمال الحصص')
                                                                    : sub?.postpaid && sub.quota !== null
                                                                    ? tr('اكتملت دورة {0} حصص',
                                                                    {
                                                                        0: number(sub.quota),
                                                                    })
                                                                    : sub?.termName
                                                                    ? sub.termName
                                                                    : tr('حساب دروس الطالب')}
                                                            </p>
                                                            <p className='timeline-balance'>
                                                                {tr('موعد التحصيل')}:{' '}
                                                                {date(invoice.dueDate, zone)} ·{' '}
                                                                {invoice.outstandingAmount === 0
                                                                    ? tr('مسددة بالكامل')
                                                                    : tr('المتبقي على الدورة: {0}',
                                                                    {
                                                                        0: money(
                                                                            invoice.outstandingAmount,
                                                                            currency,
                                                                        ),
                                                                    })}
                                                            </p>
                                                            {sub && (
                                                                <CycleDetails
                                                                    subscription={sub}
                                                                    invoice={invoice}
                                                                    currency={currency}
                                                                    zone={zone}
                                                                />
                                                            )}
                                                        </>
                                                    )
                                                    : (
                                                        <>
                                                            <p
                                                                className='timeline-balance'
                                                                hidden={Boolean(event.record.reversedAt)}
                                                            >
                                                                {tr('المتبقي على الدورات بعد الدفعة: {0}',
                                                                {
                                                                    0: money(event.remaining ?? 0, currency),
                                                                })}
                                                            </p>
                                                            {event.record.reversedAt
                                                                ? (
                                                                    <p className='text-warning'>
                                                                        {tr('أُلغي أثرها بتاريخ')}{' '}
                                                                        {date(event.record.reversedAt, zone)}
                                                                        {' '}
                                                                        · {event.record.reversalReason}
                                                                    </p>
                                                                )
                                                                : (
                                                                    <button
                                                                        className='text-link'
                                                                        onClick={() =>
                                                                            setReversing(event.record)}
                                                                    >
                                                                        {tr('تصحيح الدفعة')}
                                                                    </button>
                                                                )}
                                                            {event.record.notes && (
                                                                <p>{event.record.notes}</p>
                                                            )}
                                                        </>
                                                    )}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ol>
                        )
                        : (
                            <div className='account-empty-history'>
                                <BookOpen size={25} />
                                <strong>{tr('حسابه لسه بيبدأ')}</strong>
                                <p>{tr('لما تستحق دورة أو تسجّل دفعة، هتظهر هنا.')}</p>
                            </div>
                        )}
                </section>
            </details>
        </>
    );
}
