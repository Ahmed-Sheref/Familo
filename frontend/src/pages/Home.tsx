import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Check, UserRound, Users, Wallet } from 'lucide-react';
import { DateTime } from 'luxon';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { StudentForm } from '../components/DomainForms';
import { TodayDate } from '../components/TodayDate';
import { ErrorState, Spinner } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { GroupForm } from '../features/groups/GroupForm';
import { useAll, useSettings } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
import { api } from '../services/api';
import type { RecordData } from '../types/app-types';
import { refId, time } from '../utils/format';
import { DEFAULT_TIMEZONE } from '../utils/timezone';

export function Home()
{
    useLanguage();
    const { user } = useAuth();
    const { data: settings } = useSettings();
    const zone = settings?.timezone ?? DEFAULT_TIMEZONE;
    const day = DateTime.now().setZone(zone).toISODate()!;
    const students = useQuery(
        {
            queryKey: ['students', 'home'],
            queryFn: async () => (await api<RecordData[]>('/students?status=active&limit=2')).data,
        },
    );
    const groups = useQuery(
        {
            queryKey: ['groups', 'home'],
            queryFn: async () => (await api<RecordData[]>('/groups?status=active&limit=2')).data,
        },
    );
    const lessons = useQuery(
        {
            queryKey: ['notebook-schedule', day, 'day'],
            queryFn: async () => (await api<RecordData[]>(`/notebook-schedule?day=${day}&view=day`)).data,
            refetchInterval: 30000,
        },
    );
    const [creating, setCreating] = useState<'student' | 'group' | null>(null);
    const unpaid = useAll('invoices', { status: 'unpaid' });
    const partial = useAll('invoices', { status: 'partial' });
    const pending = students.isPending || groups.isPending || lessons.isPending || unpaid.isPending
        || partial.isPending;
    const error = students.error ?? groups.error ?? lessons.error ?? unpaid.error ?? partial.error;
    const due = [...(unpaid.data ?? []), ...(partial.data ?? [])].filter(invoice =>
        invoice.outstandingAmount > 0 && !invoice.collectionPaused
        && new Date(invoice.dueDate).getTime() <= Date.now()
    ).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const people = students.data ?? [];
    const classes = groups.data ?? [];
    const waiting = (lessons.data ?? []).filter(lesson => lesson.status === 'scheduled')
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const empty = !people.length && !classes.length && !due.length && !waiting.length;
    const booking = classes.length === 1
        ? `/schedule?group=${classes[0]._id}`
        : people.length === 1 && !classes.length
        ? `/schedule?student=${people[0]._id}`
        : '/schedule?new=1';
    const attendance = (lesson: RecordData) =>
        lesson.notebook ? `/schedule?day=${day}&attendance=${lesson._id}` : `/sessions/${lesson._id}`;
    const task = !people.length && classes.length
        ?
        {
            title: 'أضف طلاب مجموعتك',
            detail: 'المجموعة جاهزة. أضف طلابها من صفحتها، وبعدها احجز الحصة.',
            action: 'افتح المجموعة وأضف الطلاب',
            href: `/groups/${classes[0]._id}`,
        }
        : waiting.length
        ?
        {
            title: 'سجّل حضور حصتك',
            detail: 'افتح الحصة، اختار الحاضرين، وأكد. عدّاد كل طالب يتحدث تلقائيًا.',
            action: 'تسجيل حضور الحصة',
            href: attendance(waiting[0]),
        }
        : due.length
        ?
        {
            title: 'راجع المستحقات وسجّل الدفعة',
            detail: 'فيه مستحقات جاهزة للتحصيل. افتح حساب الطالب وسجّل اللي استلمته.',
            action: 'تحصيل دفعة',
            href: `/collection?student=${refId(due[0].student)}`,
        }
        :
        {
            title: 'احجز موعد حصتك',
            detail: 'طلابك جاهزين. اختار الطالب أو المجموعة وحدد الموعد.',
            action: 'حجز حصة',
            href: booking,
        };
    return (
        <div className='workspace-home home-focused'>
            <header className='home-welcome'>
                <div>
                    <h1>{tr('أهلًا {0}، نورت مساحتك', { 0: user?.name.split(' ')[0] ?? '' })}</h1>
                    <p>{tr('خطوة واحدة في كل مرة. نبدأ باللي محتاجه دلوقتي.')}</p>
                </div>
                <TodayDate />
            </header>
            {pending ? <Spinner /> : error
                ? (
                    <ErrorState
                        error={error}
                        retry={() =>
                        {
                            void Promise.allSettled([
                                students.refetch(),
                                groups.refetch(),
                                lessons.refetch(),
                                unpaid.refetch(),
                                partial.refetch(),
                            ]);
                        }}
                    />
                )
                : (
                    <>
                        <section className='home-next home-schedule' aria-labelledby='home-next-title'>
                            <div className='home-next-copy'>
                                <span className='home-next-label'>
                                    {tr(empty ? 'نجهّز أول حصة' : 'خطوتك التالية')}
                                </span>
                                <h2 id='home-next-title'>{tr(empty ? 'ابدأ بطلابك' : task.title)}</h2>
                                <p>
                                    {tr(
                                        empty
                                            ? 'بتدرّس لطالب لوحده ولا لمجموعة؟ اختار البداية المناسبة.'
                                            : task.detail,
                                    )}
                                </p>
                                {empty
                                    ? (
                                        <div className='home-start-choices'>
                                            <button
                                                className='btn primary'
                                                onClick={() => setCreating('student')}
                                            >
                                                <UserRound size={20} />
                                                {tr('أضيف طالب فردي')}
                                            </button>
                                            <button
                                                className='btn secondary'
                                                onClick={() => setCreating('group')}
                                            >
                                                <Users size={20} />
                                                {tr('أعمل مجموعة')}
                                            </button>
                                        </div>
                                    )
                                    : (
                                        <Link className='btn primary home-next-action' to={task.href}>
                                            {tr(task.action)}
                                            <ArrowLeft size={19} className='forward-arrow' />
                                        </Link>
                                    )}
                            </div>
                            {empty && (
                                <ol className='home-first-steps' aria-label={tr('بداية بسيطة')}>
                                    <li>
                                        <span>1</span>
                                        {tr('أضف طلابك')}
                                    </li>
                                    <li>
                                        <span>2</span>
                                        {tr('احجز الموعد')}
                                    </li>
                                    <li>
                                        <span>3</span>
                                        {tr('سجّل الحضور')}
                                    </li>
                                </ol>
                            )}
                        </section>
                        {!empty && (
                            <>
                                <section className='home-today' aria-labelledby='home-today-title'>
                                    <div className='home-today-title'>
                                        <h2 id='home-today-title'>{tr('حصص اليوم')}</h2>
                                        <Link to='/schedule' aria-label={tr('افتح جدولك')}>
                                            {tr('عرض الجدول')}
                                            <ArrowLeft size={16} className='forward-arrow' />
                                        </Link>
                                    </div>
                                    {waiting.length
                                        ? (
                                            <div className='home-lesson-list'>
                                                {waiting.slice(0, 3).map(lesson => (
                                                    <article className='home-lesson' key={lesson._id}>
                                                        <time dateTime={lesson.startsAt}>
                                                            {time(lesson.startsAt, zone)}
                                                        </time>
                                                        <div>
                                                            <h3>
                                                                {lesson.group?.name
                                                                    ?? lesson.student?.fullName
                                                                    ?? lesson.title}
                                                            </h3>
                                                            <p>{lesson.subject}</p>
                                                        </div>
                                                        <Link
                                                            className='btn secondary'
                                                            to={attendance(lesson)}
                                                        >
                                                            {tr(
                                                                lesson.notebook
                                                                    ? 'تسجيل الحضور'
                                                                    : 'فتح الحصة',
                                                            )}
                                                        </Link>
                                                    </article>
                                                ))}
                                            </div>
                                        )
                                        : (
                                            <p className='home-no-lessons'>
                                                <Check size={20} />
                                                {tr('لا توجد حصص بانتظار الحضور اليوم. تقدر تحجز موعدًا جديدًا من فوق.')}
                                            </p>
                                        )}
                                </section>
                                <nav className='home-core-links' aria-label={tr('لما تحتاج')}>
                                    <Link to='/students' aria-label={tr('شوف طلابك')}>
                                        <UserRound size={21} />
                                        <span>{tr('طلابك')}</span>
                                        <ArrowLeft size={16} className='forward-arrow' />
                                    </Link>
                                    <Link to='/groups' aria-label={tr('افتح المجموعات')}>
                                        <Users size={21} />
                                        <span>{tr('مجموعاتك')}</span>
                                        <ArrowLeft size={16} className='forward-arrow' />
                                    </Link>
                                    <Link to='/collection' aria-label={tr('افتح حسابات الطلاب')}>
                                        <Wallet size={21} />
                                        <span>{tr('المستحقات والدفعات')}</span>
                                        <ArrowLeft size={16} className='forward-arrow' />
                                    </Link>
                                </nav>
                            </>
                        )}
                    </>
                )}
            {creating === 'student' && <StudentForm onClose={() => setCreating(null)} />}
            {creating === 'group' && <GroupForm onClose={() => setCreating(null)} />}
        </div>
    );
}
