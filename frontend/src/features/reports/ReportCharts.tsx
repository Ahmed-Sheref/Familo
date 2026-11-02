import { DateTime } from 'luxon';
import {
    Area,
    AreaChart,
    CartesianGrid,
    Cell,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { Empty } from '../../components/UI';
import { getLocale, t as tr } from '../../i18n/translations';
import type { RecordData } from '../../types/app-types';
import { money, number } from '../../utils/format';
import { type ReportFilters, revenueSeries } from './report-period';

export default function ReportCharts(
    { data, filters, currency }: { data: RecordData; filters: ReportFilters; currency: string; },
)
{
    const chart = revenueSeries(filters, data);
    const attendance = [
        {
            name: tr('حاضر'),
            value: (data.attendanceStats.present ?? 0) + (data.attendanceStats.late ?? 0),
            color: '#3c795a',
        },
        {
            name: tr('غائب'),
            value: (data.attendanceStats.absent ?? 0) + (data.attendanceStats.excused ?? 0),
            color: '#d0ac68',
        },
    ];
    const attendanceTotal = attendance.reduce((sum, row) => sum + row.value, 0);
    return (
        <div className='report-visuals'>
            <section className='report-revenue-chart panel'>
                <div className='report-section-heading'>
                    <h2>{tr('حركة الإيرادات')}</h2>
                    <span>{tr('المبالغ المستلمة خلال الفترة')}</span>
                </div>
                {data.payments.length
                    ? (
                        <div className='report-area-chart' dir='ltr'>
                            <ResponsiveContainer width='100%' height={255}>
                                <AreaChart data={chart} margin={{ top: 15, right: 15, bottom: 0, left: 0 }}>
                                    <defs>
                                        <linearGradient id='report-income-fill' x1='0' y1='0' x2='0' y2='1'>
                                            <stop offset='0%' stopColor='#5c9469' stopOpacity={0.3} />
                                            <stop offset='100%' stopColor='#5c9469' stopOpacity={0.02} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid vertical={false} strokeDasharray='4 5' stroke='#e8ecdf' />
                                    <XAxis
                                        dataKey='date'
                                        tickFormatter={value =>
                                            DateTime.fromISO(String(value)).setLocale(getLocale()).toFormat(
                                                chart.length > 62 ? 'LLL' : 'd LLL',
                                            )}
                                        axisLine={false}
                                        tickLine={false}
                                        minTickGap={24}
                                        tick={{ fontSize: 11, fill: '#7b8475' }}
                                    />
                                    <YAxis
                                        tickFormatter={value => number(Number(value) / 100)}
                                        axisLine={false}
                                        tickLine={false}
                                        width={55}
                                        tick={{ fontSize: 11, fill: '#7b8475' }}
                                    />
                                    <Tooltip
                                        labelFormatter={value =>
                                            DateTime.fromISO(String(value)).setLocale(getLocale()).toFormat(
                                                'd LLLL yyyy',
                                            )}
                                        formatter={value => [money(Number(value), currency), tr('الإيرادات')]}
                                    />
                                    <Area
                                        type='monotone'
                                        dataKey='amount'
                                        stroke='#3c795a'
                                        strokeWidth={2.5}
                                        fill='url(#report-income-fill)'
                                        isAnimationActive={false}
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    )
                    : (
                        <Empty
                            text={tr('لا توجد دفعات في هذه الفترة')}
                            detail={tr('ستظهر حركة الإيرادات بعد تسجيل دفعة.')}
                        />
                    )}
            </section>
            <section className='report-attendance-chart panel'>
                <div className='report-section-heading'>
                    <h2>{tr('الحضور والغياب')}</h2>
                </div>
                {attendanceTotal
                    ? (
                        <>
                            <div className='report-donut'>
                                <ResponsiveContainer width='100%' height={190}>
                                    <PieChart>
                                        <Pie
                                            data={attendance}
                                            dataKey='value'
                                            nameKey='name'
                                            innerRadius={65}
                                            outerRadius={81}
                                            paddingAngle={3}
                                            isAnimationActive={false}
                                        >
                                            {attendance.map(row => <Cell key={row.name} fill={row.color} />)}
                                        </Pie>
                                        <Tooltip formatter={value => number(Number(value))} />
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className='report-donut-label'>
                                    <strong>{number(Math.round(data.summary.attendanceRate ?? 0))}٪</strong>
                                    <span>{tr('نسبة الحضور')}</span>
                                </div>
                            </div>
                            <div className='report-chart-legend'>
                                {attendance.map(row => (
                                    <span key={row.name}>
                                        <i style={{ background: row.color }} />
                                        {row.name}
                                        <strong>{number(row.value)}</strong>
                                    </span>
                                ))}
                            </div>
                        </>
                    )
                    : <Empty text={tr('لا يوجد حضور مسجل في هذه الفترة')} />}
            </section>
        </div>
    );
}
