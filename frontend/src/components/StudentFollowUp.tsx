import { useQuery } from '@tanstack/react-query';
import { ClipboardCheck, Copy, MessageSquareText } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../context/ToastContext';
import { useAction, useAll } from '../hooks/useData';
import { getLanguage, t as tr } from '../i18n/translations';
import { api, queryString, send } from '../services/api';
import type { RecordData } from '../types/app-types';
import { date, labels, localInput } from '../utils/format';
import { DEFAULT_TIMEZONE } from '../utils/timezone';
import { DatePicker } from './DatePicker';
import { ErrorState, Modal, Spinner } from './UI';

export function StudentFollowUp(
    { student, cycle, zone = DEFAULT_TIMEZONE }: { student: RecordData; cycle?: string; zone?: string; },
)
{
    const [mode, setMode] = useState('');
    return (
        <>
            <div className='follow-up-actions'>
                <button className='btn secondary' onClick={() => setMode('summary')}>
                    <MessageSquareText size={17} />
                    {tr('ملخص لولي الأمر')}
                </button>
                {!cycle && (
                    <button className='btn secondary' onClick={() => setMode('attendance')}>
                        <ClipboardCheck size={17} />
                        {tr('مراجعة الحضور')}
                    </button>
                )}
            </div>
            {mode === 'summary' && (
                <ParentSummary
                    student={student}
                    initialCycle={cycle}
                    zone={zone}
                    onClose={() => setMode('')}
                />
            )}
            {mode === 'attendance' && (
                <AttendanceReview
                    student={student}
                    zone={zone}
                    onClose={() => setMode('')}
                />
            )}
        </>
    );
}

function ParentSummary(
    { student, initialCycle, zone, onClose }: {
        student: RecordData;
        initialCycle?: string;
        zone: string;
        onClose: () => void;
    },
)
{
    const cycles = useAll('subscriptions', { student: student._id });
    const today = localInput(undefined, zone).slice(0, 10);
    const [period, setPeriod] = useState(initialCycle ? 'cycle' : 'latest');
    const [cycle, setCycle] = useState(initialCycle ?? '');
    const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
    const [to, setTo] = useState(today);
    const [language, setLanguage] = useState(getLanguage());
    const [copied, setCopied] = useState(false);
    const toast = useToast();
    const latest =
        cycles.data?.find(s =>
            s.cycleClosed || (s.quota === null && new Date(s.endsAt).getTime() <= Date.now())
        ) ?? cycles.data?.[0];
    const selectedCycle = period === 'latest' ? latest?._id : period === 'cycle' ? cycle : '';
    const query = useQuery(
        {
            queryKey: ['parent-summary', student._id, period, selectedCycle, from, to, language],
            enabled: (period !== 'cycle' || Boolean(cycle)) && (period !== 'latest' || cycles.isSuccess),
            queryFn: async () =>
                (await api<{ text: string; count: number; }>(
                    `/students/${student._id}/attendance-summary${
                        queryString(
                            {
                                language,
                                ...(selectedCycle
                                    ? { cycle: selectedCycle }
                                    :
                                    {
                                        from: period !== 'custom' ? `${today.slice(0, 7)}-01` : from,
                                        to: period !== 'custom' ? today : to,
                                    }),
                            },
                        )
                    }`,
                )).data,
        },
    );
    return (
        <Modal title={tr('ملخص لولي الأمر')} onClose={onClose}>
            <div className='book-form parent-summary'>
                <div className='summary-intro'>
                    <strong>{student.fullName}</strong>
                    <p>{tr('راجع الرسالة وانسخها لإرسالها بنفسك. تشمل الحضور فقط، من غير تفاصيل مالية.')}</p>
                </div>
                <div className='summary-filters'>
                    <label className='book-field'>
                        <span>{tr('الفترة')}</span>
                        <select
                            aria-label={tr('الفترة')}
                            value={period}
                            onChange={e =>
                            {
                                setPeriod(e.target.value);
                                setCopied(false);
                            }}
                        >
                            <option value='latest'>{tr('آخر دورة')}</option>
                            <option value='month'>{tr('الشهر الحالي')}</option>
                            <option value='custom'>{tr('فترة تختارها')}</option>
                            <option value='cycle'>{tr('دورة حصص أو ترم')}</option>
                        </select>
                    </label>
                    <label className='book-field'>
                        <span>{tr('لغة الرسالة')}</span>
                        <select
                            aria-label={tr('لغة الرسالة')}
                            value={language}
                            onChange={e =>
                            {
                                setLanguage(e.target.value as 'ar' | 'en');
                                setCopied(false);
                            }}
                        >
                            <option value='ar'>العربية</option>
                            <option value='en'>English</option>
                        </select>
                    </label>
                </div>
                {period === 'latest' && latest && (
                    <p className='book-inline-note'>
                        {latest.enrollment?.group?.name ?? latest.enrollment?.subject} ·{' '}
                        {date(latest.startsAt, zone)}
                    </p>
                )}
                {cycles.error && <ErrorState error={cycles.error} retry={cycles.refetch} />}
                {period === 'cycle'
                    ? (
                        <label className='book-field'>
                            <span>{tr('الدورة')}</span>
                            <select
                                aria-label={tr('الدورة')}
                                value={cycle}
                                onChange={e =>
                                {
                                    setCycle(e.target.value);
                                    setCopied(false);
                                }}
                            >
                                <option value=''>{tr('اختر الدورة')}</option>
                                {cycles.data?.map(s => (
                                    <option value={s._id} key={s._id}>
                                        {s.enrollment?.group?.name ?? s.enrollment?.subject} ·{' '}
                                        {s.termName || tr('دورة حصص')} · {date(s.startsAt, zone)} ·{' '}
                                        {tr(s.cycleClosed ? 'مكتملة' : 'مفتوحة')}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )
                    : period === 'custom' && (
                        <div className='summary-filters'>
                            <label className='book-field'>
                                <span>{tr('من تاريخ')}</span>
                                <DatePicker
                                    type='date'
                                    required
                                    value={from}
                                    onChange={v =>
                                    {
                                        setFrom(v);
                                        setCopied(false);
                                    }}
                                />
                            </label>
                            <label className='book-field'>
                                <span>{tr('إلى تاريخ')}</span>
                                <DatePicker
                                    type='date'
                                    required
                                    value={to}
                                    onChange={v =>
                                    {
                                        setTo(v);
                                        setCopied(false);
                                    }}
                                />
                            </label>
                        </div>
                    )}
                {query.isFetching || (period === 'latest' && cycles.isPending)
                    ? <Spinner />
                    : query.error
                    ? <ErrorState error={query.error} retry={query.refetch} />
                    : query.data
                    ? (
                        <>
                            <textarea
                                className='parent-message'
                                aria-label={tr('نص ملخص الحضور')}
                                readOnly
                                rows={14}
                                dir={language === 'ar' ? 'rtl' : 'ltr'}
                                value={query.data.text}
                                onFocus={e => e.currentTarget.select()}
                            />
                            <button
                                className='btn primary summary-copy'
                                disabled={!query.data.count}
                                onClick={async () =>
                                {
                                    try
                                    {
                                        await navigator.clipboard.writeText(query.data!.text);
                                        setCopied(true);
                                    }
                                    catch
                                    {
                                        toast(tr('حدد نص الرسالة وانسخه يدويًا من المربع.'), true);
                                    }
                                }}
                            >
                                <Copy size={18} />
                                {tr(copied ? 'تم نسخ الرسالة' : 'نسخ الرسالة')}
                            </button>
                        </>
                    )
                    : <p className='muted'>{tr('اختر الدورة لعرض الرسالة.')}</p>}
            </div>
        </Modal>
    );
}

function AttendanceReview(
    { student, zone, onClose }: { student: RecordData; zone: string; onClose: () => void; },
)
{
    const attendance = useAll('attendance', { student: student._id });
    const [selected, setSelected] = useState<RecordData>();
    return (
        <Modal title={`${tr('مراجعة الحضور')} · ${student.fullName}`} onClose={onClose}>
            <div className='book-form'>
                <p className='book-inline-note'>
                    {tr('التصحيح محفوظ في السجل. لو الدورة مدفوعة، الحصة الناقصة تفضل للطالب من غير دفع جديد.')}
                </p>
                {attendance.isPending
                    ? <Spinner />
                    : attendance.error
                    ? <ErrorState error={attendance.error} retry={attendance.refetch} />
                    : (
                        <div className='attendance-review-list'>
                            {[...(attendance.data ?? [])].sort((a, b) =>
                                String(b.session?.startsAt).localeCompare(String(a.session?.startsAt))
                            ).map(a => (
                                <div className='attendance-review-row' key={a._id}>
                                    <div>
                                        <strong>{date(a.session?.startsAt, zone, true)}</strong>
                                        <small>
                                            {a.enrollment?.subject} · {labels[a.status]} ·{' '}
                                            {tr(a.deduct ? 'محسوبة' : 'غير محسوبة')}
                                        </small>
                                    </div>
                                    {a.session?.notebook && a.session.status === 'completed' && (
                                        <button
                                            className='btn secondary'
                                            onClick={() => setSelected(a)}
                                        >
                                            {tr('تصحيح')}
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                {selected && <Correction row={selected} onClose={() => setSelected(undefined)} />}
            </div>
        </Modal>
    );
}
function Correction({ row, onClose }: { row: RecordData; onClose: () => void; })
{
    const action = useAction();
    const [reason, setReason] = useState('');
    const [key] = useState(() => crypto.randomUUID());
    const next = row.status === 'present' ? 'absent' : 'present';
    return (
        <Modal title={tr('تصحيح الحضور')} onClose={onClose}>
            <form
                className='book-form'
                onSubmit={async e =>
                {
                    e.preventDefault();
                    if (
                        await action.run(() =>
                            send(`/attendance/${row._id}/correct`, 'POST',
                            {
                                status: next,
                                reason,
                                expectedVersion: row.version,
                                idempotencyKey: key,
                            })
                        )
                    )
                    {
                        onClose();
                    }
                }}
            >
                <p>{labels[row.status]} ← {labels[next]}</p>
                <label className='book-field'>
                    <span>{tr('سبب التصحيح')}</span>
                    <textarea
                        required
                        minLength={3}
                        maxLength={500}
                        value={reason}
                        onChange={e => setReason(e.target.value)}
                    />
                </label>
                <button className='btn primary' disabled={action.busy}>{tr('تأكيد التصحيح')}</button>
            </form>
        </Modal>
    );
}

export function ReversePayment({ payment, onClose }: { payment: RecordData; onClose: () => void; })
{
    const action = useAction();
    const [reason, setReason] = useState('');
    const [key] = useState(() => crypto.randomUUID());
    return (
        <Modal title={tr('تصحيح دفعة مسجلة')} onClose={onClose}>
            <form
                className='book-form'
                onSubmit={async e =>
                {
                    e.preventDefault();
                    if (
                        await action.run(() =>
                            send(`/payments/${payment._id}/reverse`, 'POST', { reason, idempotencyKey: key })
                        )
                    )
                    {
                        onClose();
                    }
                }}
            >
                <p>
                    {tr('سيتم إلغاء أثر الدفعة بالكامل مع الاحتفاظ بها وسبب التصحيح في السجل. بعدها تقدر تسجّل الدفعة الصحيحة.')}
                </p>
                <label className='book-field'>
                    <span>{tr('سبب التصحيح')}</span>
                    <textarea
                        required
                        minLength={3}
                        maxLength={500}
                        value={reason}
                        onChange={e => setReason(e.target.value)}
                    />
                </label>
                <button className='btn primary' disabled={action.busy}>{tr('تأكيد إلغاء أثر الدفعة')}</button>
            </form>
        </Modal>
    );
}
