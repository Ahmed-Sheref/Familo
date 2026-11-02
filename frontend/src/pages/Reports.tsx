import { useQuery } from '@tanstack/react-query';
import {
    ArrowDownRight,
    ArrowUpRight,
    CalendarCheck2,
    Download,
    SlidersHorizontal,
    Users,
    Wallet,
} from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { ErrorState, Spinner, Table } from '../components/UI';
import { useToast } from '../context/ToastContext';
import { downloadReport } from '../features/reports/download-report';
import { reportColumns } from '../features/reports/report-columns';
import { type ReportFilters, reportPeriod } from '../features/reports/report-period';
import { ReportFilterForm } from '../features/reports/ReportFilters';
import { useSettings } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
import { api, queryString } from '../services/api';
import type { RecordData } from '../types/app-types';
import { date, money, number, toISO } from '../utils/format';
import { DEFAULT_TIMEZONE } from '../utils/timezone';

const ReportCharts = lazy(() => import('../features/reports/ReportCharts'));
const details =
{
    revenue: [['payments', 'الدفعات المستلمة'], ['unpaidInvoices', 'المبالغ غير المسددة'], [
        'revenueByStudent',
        'الإيرادات حسب الطالب',
    ], ['paymentMethods', 'طرق الدفع']],
    attendance: [['attendance', 'تفاصيل الحضور'], ['performance', 'انتظام الطلاب']],
    lessons: [['sessions', 'تفاصيل الحصص'], ['subscriptions', 'دورات الطلاب']],
};

export function Reports()
{
    useLanguage();
    const { data: settings } = useSettings();
    const zone = settings?.timezone ?? DEFAULT_TIMEZONE;
    const currency = settings?.currency ?? 'SAR';
    const [period, setPeriod] = useState('month');
    const [filters, setFilters] = useState<ReportFilters>(() => (
        { ...reportPeriod('month', zone), student: '', group: '' }
    ));
    const [filtering, setFiltering] = useState(false);
    const [category, setCategory] = useState<keyof typeof details>('revenue');
    const [detail, setDetail] = useState('payments');
    const [exporting, setExporting] = useState(false);
    const toast = useToast();
    const parameters =
    {
        from: toISO(filters.from, zone),
        to: toISO(filters.to, zone, true),
        student: filters.student,
        group: filters.group,
    };
    const query = useQuery(
        {
            queryKey: ['reports', parameters],
            queryFn: async () => (await api<RecordData>(`/reports${queryString(parameters)}`)).data,
        },
    );
    const data = query.data;
    const change = data?.summary.revenueChange;
    const categoryOptions = [['revenue', 'الإيرادات'], ['attendance', 'الحضور والغياب'], [
        'lessons',
        'الحصص والاشتراكات',
    ]] as const;
    return (
        <div className='reports-workspace'>
            <header className='reports-heading'>
                <div>
                    <h1>{tr('التقارير والإحصائيات')}</h1>
                    <p>{date(toISO(filters.from, zone), zone)} — {date(toISO(filters.to, zone), zone)}</p>
                </div>
                <button
                    className='btn secondary'
                    disabled={exporting || !data}
                    onClick={async () =>
                    {
                        setExporting(true);
                        try
                        {
                            await downloadReport(parameters, detail, filters.from);
                        }
                        catch (error)
                        {
                            toast((error as Error).message, true);
                        }
                        finally
                        {
                            setExporting(false);
                        }
                    }}
                >
                    <Download size={17} />
                    {tr('تحميل التقرير')}
                </button>
            </header>
            <div className='report-period-toolbar'>
                <div className='report-periods' aria-label={tr('فترة التقرير')}>
                    {[['today', 'اليوم'], ['week', 'هذا الأسبوع'], ['month', 'هذا الشهر'], [
                        'previous',
                        'الشهر السابق',
                    ]].map(([value, label]) => (
                        <button
                            key={value}
                            aria-pressed={period === value}
                            onClick={() =>
                            {
                                setPeriod(value!);
                                setFilters({ ...filters, ...reportPeriod(value!, zone) });
                            }}
                        >
                            {tr(label!)}
                        </button>
                    ))}
                </div>
                <button
                    className={`btn secondary ${filtering ? 'is-selected' : ''}`}
                    aria-expanded={filtering}
                    onClick={() => setFiltering(!filtering)}
                >
                    <SlidersHorizontal size={17} />
                    {tr('تصفية التقرير')}
                    {(filters.student || filters.group) && <span className='report-filter-dot' />}
                </button>
            </div>
            {(filters.student || filters.group) && (
                <div className='report-active-filters'>
                    {filters.group && (
                        <button
                            aria-label={tr('إلغاء تصفية المجموعة')}
                            onClick={() => setFilters({ ...filters, group: '', groupName: '' })}
                        >
                            {tr('المجموعة')}: {filters.groupName} ×
                        </button>
                    )}
                    {filters.student && (
                        <button
                            aria-label={tr('إلغاء تصفية الطالب')}
                            onClick={() => setFilters({ ...filters, student: '', studentName: '' })}
                        >
                            {tr('الطالب')}: {filters.studentName} ×
                        </button>
                    )}
                </div>
            )}
            {filtering && (
                <ReportFilterForm
                    value={filters}
                    onClose={() => setFiltering(false)}
                    onApply={value =>
                    {
                        setFilters(value);
                        setPeriod('custom');
                        setFiltering(false);
                    }}
                />
            )}
            {query.isPending
                ? <Spinner />
                : query.error || !data
                ? <ErrorState error={query.error} retry={query.refetch} />
                : (
                    <>
                        <section className='report-metrics' aria-label={tr('ملخص التقرير')}>
                            <article className='report-metric report-metric-income'>
                                <span className='report-metric-label'>
                                    <Wallet size={19} />
                                    {tr('الإيرادات المستلمة')}
                                </span>
                                <strong>{money(data.summary.revenue, currency)}</strong>
                                {change !== null && change !== undefined
                                    ? (
                                        <small className='report-comparison'>
                                            {change >= 0
                                                ? <ArrowUpRight size={15} />
                                                : <ArrowDownRight size={15} />}
                                            {number(Math.abs(Math.round(change)))}٪ {tr(
                                                change >= 0
                                                    ? 'زيادة عن الفترة السابقة'
                                                    : 'أقل من الفترة السابقة',
                                            )}
                                        </small>
                                    )
                                    : <small>{tr('إجمالي الدفعات خلال الفترة')}</small>}
                            </article>
                            <article className='report-metric'>
                                <span className='report-metric-label'>
                                    <CalendarCheck2 size={19} />
                                    {tr('الحصص المكتملة')}
                                </span>
                                <strong>
                                    {number(data.summary.completed)}
                                    <small>{tr('حصة')}</small>
                                </strong>
                                <small>
                                    {tr('{0} ساعة تدريس',
                                    {
                                        0: number(Math.round(data.summary.teachingHours * 10) / 10),
                                    })}
                                </small>
                            </article>
                            <article className='report-metric'>
                                <span className='report-metric-label'>
                                    <Users size={19} />
                                    {tr('نسبة الحضور')}
                                </span>
                                <strong>
                                    {data.summary.attendanceRate === null
                                        ? '—'
                                        : `${number(Math.round(data.summary.attendanceRate))}٪`}
                                </strong>
                                <small>
                                    {tr('{0} طلاب لهم حضور مسجل', { 0: number(data.summary.studentCount) })}
                                </small>
                            </article>
                            <article className='report-metric'>
                                <span className='report-metric-label'>
                                    <Wallet size={19} />
                                    {tr('المستحق الآن')}
                                </span>
                                <strong>{money(data.summary.outstanding, currency)}</strong>
                                <small>{tr('على {0} طلاب', { 0: number(data.summary.debtors) })}</small>
                            </article>
                        </section>
                        <Suspense fallback={<Spinner />}>
                            <ReportCharts data={data} filters={filters} currency={currency} />
                        </Suspense>
                        <div className='report-lesson-totals'>
                            <span>
                                {tr('مؤجلة')} <strong>{number(data.summary.postponed)}</strong>
                            </span>
                            <span>
                                {tr('تعويضية')} <strong>{number(data.summary.makeup)}</strong>
                            </span>
                            <span>
                                {tr('ملغاة')} <strong>{number(data.summary.cancelled)}</strong>
                            </span>
                        </div>
                        <section className='report-details panel'>
                            <div className='report-details-toolbar'>
                                <div
                                    className='report-detail-tabs'
                                    role='tablist'
                                    aria-label={tr('نوع التقرير')}
                                >
                                    {categoryOptions.map(([value, label]) => (
                                        <button
                                            key={value}
                                            role='tab'
                                            aria-selected={category === value}
                                            onClick={() =>
                                            {
                                                setCategory(value);
                                                setDetail(details[value][0]![0]!);
                                            }}
                                        >
                                            {tr(label)}
                                        </button>
                                    ))}
                                </div>
                                <select
                                    aria-label={tr('تفاصيل التقرير')}
                                    value={detail}
                                    onChange={event => setDetail(event.target.value)}
                                >
                                    {details[category].map(([value, label]) => (
                                        <option key={value} value={value}>{tr(label!)}</option>
                                    ))}
                                </select>
                            </div>
                            <Table
                                rows={(data[detail] ?? []).map((row: RecordData, index: number) => (
                                    { ...row, _id: row._id ?? String(index) }
                                ))}
                                columns={reportColumns(detail, zone, currency)}
                            />
                        </section>
                        <p className='report-scope-note'>
                            {tr('الإيرادات والحضور حسب الفترة المختارة. المستحقات تعرض الأرصدة الحالية.')}
                        </p>
                    </>
                )}
        </div>
    );
}
