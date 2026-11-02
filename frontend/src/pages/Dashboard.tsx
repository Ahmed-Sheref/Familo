import { useQuery } from '@tanstack/react-query';
import {
    ArrowLeft,
    CalendarDays,
    CheckCircle2,
    ChevronLeft,
    Clock3,
    Plus,
    Users,
    Wallet,
} from 'lucide-react';
import { DateTime } from 'luxon';
import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Empty, ErrorState, PageHeader, Spinner, Table } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { getLocale } from '../i18n/translations';
import { t as tr } from '../i18n/translations';
import { api } from '../services/api';
import type { RecordData } from '../types/app-types';
import { date, labels, money, number, time } from '../utils/format';
import { DEFAULT_TIMEZONE } from '../utils/timezone';
const InsightsCharts = lazy(() => import('../components/InsightsCharts'));

export function Dashboard()
{
    useLanguage();
    const query = useQuery(
        { queryKey: ['dashboard'], queryFn: async () => (await api<RecordData>('/dashboard')).data },
    );
    const { data: config } = useSettings();
    const { user } = useAuth();
    const [insights, setInsights] = useState(false);
    if (query.isPending)
    {
        return <Spinner />;
    }
    if (query.error || !query.data)
    {
        return <ErrorState error={query.error} retry={query.refetch} />;
    }
    const data = query.data;
    const stats = data.stats;
    const firstName = user?.name.split(' ')[0];
    const today = DateTime.now().setZone(config?.timezone ?? DEFAULT_TIMEZONE);
    const lessons = data.today.filter((lesson: RecordData) => lesson.status !== 'cancelled');
    const needsAttention = stats.lowBalances + stats.expiringSoon + stats.expiredSubscriptions;
    return (
        <div className='teacher-home'>
            <PageHeader
                title={tr('أهلاً {0}، يوماً مثمراً ✦', { '0': firstName })}
                subtitle={tr('خلّينا نبدأ بحصص النهارده. باقي التفاصيل موجودة وقت ما تحتاجها.')}
                actions={
                    <Link className='btn primary' to='/sessions?new=1'>
                        <Plus size={19} />
                        {tr('إضافة حصة')}
                    </Link>
                }
            />
            <section className='quick-actions' aria-label={tr('اختصارات سريعة')}>
                <Link to='/students?new=1'>
                    <span className='quick-icon'>
                        <Users size={21} />
                    </span>
                    <span>
                        <strong>{tr('إضافة طالب')}</strong>
                        <small>{tr('سجّل بيانات طالب جديد')}</small>
                    </span>
                    <Plus size={18} />
                </Link>
                <Link to='/payments?new=1'>
                    <span className='quick-icon gold'>
                        <Wallet size={21} />
                    </span>
                    <span>
                        <strong>{tr('تسجيل دفعة')}</strong>
                        <small>{tr('احفظ المبلغ اللي استلمته')}</small>
                    </span>
                    <Plus size={18} />
                </Link>
                <Link to='/sessions'>
                    <span className='quick-icon blue'>
                        <CheckCircle2 size={21} />
                    </span>
                    <span>
                        <strong>{tr('تسجيل الحضور')}</strong>
                        <small>{tr('افتح الحصة وسجّل الحضور')}</small>
                    </span>
                    <ChevronLeft size={18} />
                </Link>
            </section>
            <div className='home-workspace'>
                <section className='panel home-schedule'>
                    <div className='panel-heading'>
                        <div>
                            <h2>
                                {tr('حصص اليوم')} <span className='count-pill'>{number(lessons.length)}</span>
                            </h2>
                            <p>{today.setLocale(getLocale()).toFormat(tr('cccc، d LLLL'))}</p>
                        </div>
                        <Link className='text-link' to='/sessions'>
                            {tr('الجدول كامل')}
                            <ChevronLeft size={16} />
                        </Link>
                    </div>
                    {lessons.length
                        ? (
                            <div className='today-list'>
                                {lessons.map((lesson: RecordData) => (
                                    <Link
                                        to={`/sessions/${lesson._id}`}
                                        className='today-item'
                                        key={lesson._id}
                                    >
                                        <div className='lesson-time'>
                                            <strong>{time(lesson.startsAt, config?.timezone)}</strong>
                                            <span>
                                                {number(
                                                    (new Date(lesson.endsAt).getTime()
                                                        - new Date(lesson.startsAt).getTime()) / 60000,
                                                )} {tr('دقيقة')}
                                            </span>
                                        </div>
                                        <span className={`lesson-line ${lesson.type}`} />
                                        <div className='lesson-description'>
                                            <strong>{lesson.title}</strong>
                                            <span>
                                                {lesson.group?.name ?? lesson.student?.fullName} ·{' '}
                                                {lesson.subject}
                                            </span>
                                        </div>
                                        <Badge value={lesson.status} />
                                        <ChevronLeft size={17} />
                                    </Link>
                                ))}
                            </div>
                        )
                        : (
                            <Empty
                                text={tr('مفيش حصص مجدولة النهارده')}
                                detail={tr('اختار موعد الحصة، وحدد الطالب أو المجموعة. هنرتّب لك الباقي.')}
                                action={
                                    <Link className='btn secondary' to='/sessions?new=1'>
                                        <Plus size={17} />
                                        {tr('جدولة حصة')}
                                    </Link>
                                }
                            />
                        )}
                </section>
                <aside className='home-side'>
                    <section className='panel home-attention'>
                        <div className='panel-heading'>
                            <h2>{tr('تحتاج متابعة')}</h2>
                            <Clock3 size={20} className='muted' />
                        </div>
                        {needsAttention
                            ? (
                                <div className='attention-links'>
                                    {stats.lowBalances > 0 && (
                                        <Link to='/subscriptions'>
                                            <span>{tr('طلاب رصيدهم قرب يخلص')}</span>
                                            <strong>{number(stats.lowBalances)}</strong>
                                        </Link>
                                    )}
                                    {stats.expiringSoon + stats.expiredSubscriptions > 0 && (
                                        <Link to='/subscriptions'>
                                            <span>{tr('اشتراكات تحتاج تجديد')}</span>
                                            <strong>
                                                {number(stats.expiringSoon + stats.expiredSubscriptions)}
                                            </strong>
                                        </Link>
                                    )}
                                </div>
                            )
                            : (
                                <div className='home-all-good'>
                                    <CheckCircle2 size={26} />
                                    <strong>{tr('كل الأمور بخير')}</strong>
                                    <p>{tr('هننبّهك لو فيه حاجة تحتاج متابعتك.')}</p>
                                </div>
                            )}
                        <Link className='home-attention-footer' to='/notifications'>
                            {tr('كل التنبيهات')}
                            <ArrowLeft size={16} />
                        </Link>
                    </section>
                    <Link className='home-balance' to='/payments'>
                        <span>{tr('المبالغ المطلوب تحصيلها')}</span>
                        <strong>{money(stats.outstanding, config?.currency)}</strong>
                        <span>
                            {tr('شوف الفواتير والتفاصيل')}
                            <ArrowLeft size={16} />
                        </span>
                    </Link>
                </aside>
            </div>
            {stats.totalStudents === 0 && (
                <section className='onboarding-card'>
                    <span className='onboarding-number'>1</span>
                    <div>
                        <h2>{tr('ابدأ بإضافة أول طالب')}</h2>
                        <p>{tr('بعدها تقدر تحدد اشتراكه وتضيف حصصه خطوة بخطوة.')}</p>
                    </div>
                    <Link className='btn secondary' to='/students?new=1'>
                        {tr('إضافة أول طالب')}
                        <ArrowLeft size={17} />
                    </Link>
                </section>
            )}
            <div className='home-summary'>
                <span>
                    <Users size={17} />
                    {number(stats.activeStudents)} {tr('طالب نشط')}
                </span>
                <span>
                    <CalendarDays size={17} />
                    {number(stats.completedLessons)} {tr('حصة مكتملة')}
                </span>
                <Link to='/reports'>
                    {tr('محتاج تفاصيل أكتر؟ افتح التقارير')}
                    <ChevronLeft size={15} />
                </Link>
            </div>
            <section className='home-details'>
                <button
                    className='text-link'
                    aria-expanded={insights}
                    aria-controls='home-insights'
                    onClick={() => setInsights(value => !value)}
                >
                    {tr('عرض تفاصيل وإحصائيات إضافية')}
                </button>
                {insights && (
                    <div id='home-insights'>
                        <div className='insight-stats'>
                            {[
                                [tr('إجمالي الطلاب'), number(stats.totalStudents)],
                                [tr('طلاب غير نشطين'), number(stats.inactiveStudents)],
                                [tr('طلاب مؤرشفين'), number(stats.archivedStudents)],
                                [tr('إجمالي المجموعات'), number(stats.totalGroups)],
                                [tr('حصص قادمة'), number(stats.upcomingLessons)],
                                [tr('اشتراكات تنتهي قريباً'), number(stats.expiringSoon)],
                                [tr('اشتراكات منتهية'), number(stats.expiredSubscriptions)],
                                [tr('المحصّل هذا الشهر'), money(stats.collectedThisMonth, config?.currency)],
                            ].map(([label, value]) => (
                                <div key={label}>
                                    <span>{label}</span>
                                    <strong>{value}</strong>
                                </div>
                            ))}
                        </div>
                        <Suspense fallback={<Spinner />}>
                            <InsightsCharts
                                revenue={data.revenueChart}
                                attendance={data.attendanceChart}
                                currency={config?.currency}
                            />
                        </Suspense>
                        <div className='panel'>
                            <div className='panel-heading'>
                                <h2>{tr('آخر المدفوعات')}</h2>
                            </div>
                            <Table<RecordData>
                                rows={data.recentPayments}
                                empty={tr('لم تُسجّل مدفوعات بعد')}
                                columns={[
                                    { label: tr('الطالب'), render: payment => payment.student?.fullName },
                                    {
                                        label: tr('التاريخ'),
                                        render: payment => date(payment.paymentDate, config?.timezone),
                                    },
                                    {
                                        label: tr('المبلغ'),
                                        render: payment => money(payment.amount, config?.currency),
                                    },
                                    { label: tr('الطريقة'), render: payment => labels[payment.method] },
                                ]}
                            />
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}
