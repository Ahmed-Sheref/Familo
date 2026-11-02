import { Check, CheckCircle2, Copy, X } from 'lucide-react';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useSettings } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { getLanguage, t as tr } from '../i18n/translations';
import { date, number } from '../utils/format';
import { DEFAULT_TIMEZONE } from '../utils/timezone';
import { useAuth } from './AuthContext';
import { useDismissToasts, useToast } from './ToastContext';

export interface AttendanceProgress
{
    student: string;
    name: string;
    status: 'present' | 'absent' | 'postponed';
    counted: boolean;
    completed: number;
    quota: number | null;
    remaining: number | null;
    cycleClosed: boolean;
}
export interface AttendanceReceipt
{
    lesson: string;
    startsAt: string;
    subject: string;
    kind: 'group' | 'individual';
    students: AttendanceProgress[];
}
const Context = createContext<(receipt?: AttendanceReceipt) => void>(() =>
{});
export const useAttendanceFeedback = () => useContext(Context);

function progressText(row: AttendanceProgress)
{
    return row.quota === null
        ? tr('{0} حصص مسجلة في الترم', { 0: number(row.completed) })
        : tr('أكمل {0} من {1} حصص · المتبقي {2}',
        {
            0: number(row.completed),
            1: number(row.quota),
            2: number(row.remaining ?? 0),
        });
}
export function AttendanceFeedbackProvider({ children }: { children: ReactNode; })
{
    useLanguage();
    const { user } = useAuth();
    const { pathname } = useLocation();
    const { data: settings } = useSettings();
    const toast = useToast();
    const dismissToasts = useDismissToasts();
    const [receipt, setReceipt] = useState<AttendanceReceipt>();
    const [copied, setCopied] = useState('');
    const zone = settings?.timezone ?? DEFAULT_TIMEZONE;
    useEffect(() =>
    {
        setReceipt(undefined);
        setCopied('');
    }, [user?.id, pathname]);
    const show = (value?: AttendanceReceipt) =>
    {
        if (value)
        {
            dismissToasts();
            setReceipt(value);
            setCopied('');
        }
    };
    const message = (row: AttendanceProgress) =>
    {
        const en = getLanguage() === 'en';
        const status = row.status === 'present'
            ? en ? 'Attendance recorded' : 'تم تسجيل الحضور'
            : row.status === 'postponed'
            ? en ? 'Lesson postponed' : 'الحصة مؤجلة'
            : en
            ? 'Absence recorded'
            : 'تم تسجيل الغياب';
        return [
            en ? `Hello, ${row.name}’s parent 🌿` : `مرحبًا ولي أمر ${row.name} 🌿`,
            `${status}: ${row.name}`,
            `${receipt?.subject} · ${date(receipt?.startsAt, zone, true)}`,
            progressText(row),
            ...(row.status === 'present' && !row.counted
                ? [
                    en
                        ? 'This makeup did not count again; the original lesson was already counted.'
                        : 'التعويض لم يُحسب مرة أخرى؛ الحصة الأصلية محسوبة بالفعل.',
                ]
                : []),
            '',
            en
                ? 'Thank you for following their progress. Wishing them every success!'
                : 'شكرًا لمتابعتكم، ونتمنى له دوام التوفيق!',
        ].join('\n');
    };
    const copy = async (text: string, key: string) =>
    {
        try
        {
            await navigator.clipboard.writeText(text);
            setCopied(key);
        }
        catch
        {
            toast(tr('تعذر النسخ. افتح ملخص ولي الأمر من حساب الطالب لنسخ الرسالة يدويًا.'), true);
        }
    };
    return (
        <Context.Provider value={show}>
            {children}
            {receipt && user && (
                <section className='attendance-feedback' role='region' aria-label={tr('ملخص الحصة المسجلة')}>
                    <header>
                        <span className='feedback-success'>
                            <CheckCircle2 size={22} />
                        </span>
                        <div>
                            <h2>{tr('الحصة اتسجّلت بنجاح')}</h2>
                            <p>{receipt.subject} · {date(receipt.startsAt, zone)}</p>
                        </div>
                        <button
                            className='icon-button'
                            aria-label={tr('إغلاق ملخص الحصة')}
                            onClick={() =>
                                setReceipt(undefined)}
                        >
                            <X size={18} />
                        </button>
                    </header>
                    <div className='feedback-students' aria-live='polite'>
                        {receipt.students.map(row => (
                            <article key={row.student} className='feedback-student'>
                                <div className='feedback-student-title'>
                                    <strong>{row.name}</strong>
                                    <span className={`feedback-attendance feedback-${row.status}`}>
                                        {tr(
                                            row.status === 'present'
                                                ? 'حاضر'
                                                : row.status === 'postponed'
                                                ? 'مؤجلة'
                                                : 'غائب',
                                        )}
                                    </span>
                                </div>
                                <p>{progressText(row)}</p>
                                {row.quota !== null && (
                                    <div
                                        className='feedback-progress'
                                        role='progressbar'
                                        aria-label={tr('تقدم حصص {0}', { 0: row.name })}
                                        aria-valuemin={0}
                                        aria-valuemax={row.quota}
                                        aria-valuenow={row.completed}
                                    >
                                        <i
                                            style={
                                            {
                                                width: `${
                                                    Math.min(
                                                        100,
                                                        row.quota ? row.completed / row.quota * 100 : 0,
                                                    )
                                                }%`,
                                            }}
                                        />
                                    </div>
                                )}
                                <div className='feedback-student-bottom'>
                                    <small>
                                        {tr(
                                            row.status === 'postponed'
                                                ? 'المؤجلة لا تحسب من الحصص.'
                                                : row.status === 'absent'
                                                ? 'الغياب لا يزيد عدد حصصه.'
                                                : !row.counted
                                                ? 'تعويض محفوظ، من غير احتساب مرتين.'
                                                : row.cycleClosed
                                                ? 'اكتملت دورة الحصص.'
                                                : 'الحضور اتحسب بنجاح.',
                                        )}
                                    </small>
                                    <button
                                        className='text-link'
                                        onClick={() => void copy(message(row), row.student)}
                                    >
                                        {copied === row.student ? <Check size={14} /> : <Copy size={14} />}
                                        {tr(copied === row.student ? 'تم النسخ' : 'نسخ رسالة الطالب')}
                                    </button>
                                </div>
                            </article>
                        ))}
                    </div>
                    <footer>
                        {receipt.students.length > 1 && (
                            <button
                                className='btn secondary'
                                onClick={() =>
                                    void copy(
                                        receipt.students.map(message).join('\n\n──────────\n\n'),
                                        'all',
                                    )}
                            >
                                {tr(copied === 'all' ? 'تم نسخ الرسائل' : 'نسخ كل الرسائل')}
                            </button>
                        )}
                        <button
                            className='btn primary'
                            onClick={() =>
                                setReceipt(undefined)}
                        >
                            {tr('تمام، شكرًا')}
                        </button>
                    </footer>
                </section>
            )}
        </Context.Provider>
    );
}
