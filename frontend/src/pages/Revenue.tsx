import { Search, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Empty, ErrorState, Spinner } from '../components/UI';
import { StudentAccount } from '../features/revenue/student-account';
import { StudentAccountPanel } from '../features/revenue/StudentAccountPanel';
import { useAll, useSettings } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
import { money, number, refId } from '../utils/format';
import { DEFAULT_TIMEZONE } from '../utils/timezone';

export function Revenue()
{
    useLanguage();
    const students = useAll('students');
    const enrollments = useAll('enrollments');
    const invoices = useAll('invoices');
    const { data: config } = useSettings();
    const [params, setParams] = useSearchParams();
    const [search, setSearch] = useState('');
    const [group, setGroup] = useState('');
    const [scope, setScope] = useState('due');
    const selectedId = params.get('student') ?? '';
    const queries = [students, enrollments, invoices];
    if (queries.some(q => q.isPending))
    {
        return <Spinner />;
    }
    const failed = queries.find(q => q.error);
    if (failed)
    {
        return (
            <ErrorState
                error={failed.error}
                retry={() =>
                {
                    queries.forEach(q => void q.refetch());
                }}
            />
        );
    }
    const currency = config?.currency ?? 'SAR';
    const accounts: StudentAccount[] = students.data!.map(student =>
    {
        const bills = invoices.data!.filter(i => refId(i.student) === student._id && i.status !== 'void');
        const due = bills.filter(i => !i.collectionPaused && new Date(i.dueDate).getTime() <= Date.now())
            .reduce(
                (sum, i) => sum + i.outstandingAmount,
                0,
            );
        const total = bills.filter(i => !i.collectionPaused).reduce((sum, i) => sum + i.outstandingAmount, 0);
        return (
            {
                student,
                invoices: bills,
                enrollments: enrollments.data!.filter(e => refId(e.student) === student._id),
                due,
                total,
                future: total - due,
            }
        );
    }).sort((a, b) =>
        Number(b.due > 0) - Number(a.due > 0) || Number(b.total > 0) - Number(a.total > 0)
        || a.student.fullName.localeCompare(b.student.fullName)
    );
    const groups = new Map<string, string>();
    for (const enrollment of enrollments.data!)
    {
        if (enrollment.group)
        {
            groups.set(refId(enrollment.group), enrollment.group.name);
        }
    }
    const visible = accounts.filter(a =>
        `${a.student.fullName} ${a.student.phone}`.toLowerCase().includes(search.trim().toLowerCase())
        && (!group || a.enrollments.some(e => refId(e.group) === group))
        && (scope === 'all' || a.due > 0)
    );
    const selected = accounts.find(a => a.student._id === selectedId);
    return (
        <div className={`collection-workspace ${selected ? 'has-account' : ''}`}>
            <div className='book-page-heading'>
                <div>
                    <h1>{tr('الإيرادات')}</h1>
                    <p>{tr('شوف مين عليه فلوس، افتح اسمه، وسجّل المبلغ اللي استلمته.')}</p>
                </div>
            </div>
            <section className='collection-overview' aria-label={tr('ملخص التحصيل')}>
                <div>
                    <span>{tr('المطلوب تحصيله الآن')}</span>
                    <strong>
                        {money(accounts.reduce((sum, account) => sum + account.due, 0), currency)}
                    </strong>
                </div>
                <div>
                    <span>{tr('طلاب عليهم مستحقات')}</span>
                    <strong>{number(accounts.filter(account => account.due > 0).length)}</strong>
                </div>
                <Link to='/reports'>{tr('مراجعة الحضور والتحصيل')}</Link>
            </section>
            <div className='collection-layout'>
                <aside className='account-directory' aria-label={tr('حسابات الطلاب')}>
                    <div className='collection-filters' aria-label={tr('عرض الحسابات')}>
                        <button aria-pressed={scope === 'due'} onClick={() => setScope('due')}>
                            {tr('عليهم مستحقات')}
                        </button>
                        <button aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
                            {tr('كل الطلاب')}
                        </button>
                    </div>
                    <div className='account-directory-search'>
                        <label className='book-search'>
                            <Search size={18} />
                            <input
                                aria-label={tr('ابحث عن طالب في الإيرادات')}
                                placeholder={tr('اسم الطالب أو رقم الهاتف')}
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                            />
                        </label>
                        <select
                            aria-label={tr('اختيار مجموعة للتحصيل')}
                            value={group}
                            onChange={e => setGroup(e.target.value)}
                        >
                            <option value=''>{tr('كل المجموعات')}</option>
                            {[...groups].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                        </select>
                    </div>
                    <div className='directory-caption'>
                        <strong>{tr('الطلاب')}</strong>
                        <span>{number(visible.length)}</span>
                    </div>
                    <div className='account-student-list'>
                        {visible.map(account => (
                            <button
                                className={`account-student ${
                                    account.student._id === selectedId ? 'selected' : ''
                                }`}
                                key={account.student._id}
                                aria-pressed={account.student._id === selectedId}
                                onClick={() => setParams({ student: account.student._id })}
                            >
                                <span className='account-initial'>
                                    {account.student.fullName.slice(0, 1)}
                                </span>
                                <span className='account-student-name'>
                                    <strong>{account.student.fullName}</strong>
                                    <small>
                                        {account.due > 0
                                            ? tr('مطلوب تحصيله')
                                            : account.future > 0
                                            ? tr('موعده لسه ما جاش')
                                            : tr('لا يوجد مستحق')}
                                    </small>
                                </span>
                                <span className={`account-student-amount ${account.due > 0 ? 'due' : ''}`}>
                                    {money(account.due || account.future, currency)}
                                </span>
                            </button>
                        ))}
                    </div>
                    {!visible.length && (
                        <Empty
                            text={tr(scope === 'due' ? 'مفيش مستحقات في القائمة دي' : 'لا توجد نتائج')}
                            detail={tr('اختار كل الطلاب لعرض باقي الحسابات، أو غيّر البحث.')}
                        />
                    )}
                </aside>
                <section className='account-detail' aria-label={tr('حساب الطالب المختار')}>
                    {selected
                        ? (
                            <StudentAccountPanel
                                key={selected.student._id}
                                account={selected}
                                currency={currency}
                                zone={config?.timezone ?? DEFAULT_TIMEZONE}
                                onBack={() => setParams({})}
                            />
                        )
                        : (
                            <div className='account-welcome'>
                                <span>
                                    <Wallet size={35} />
                                </span>
                                <h2>{tr('اختار طالب وافتح حسابه')}</h2>
                                <p>{tr('هنا هتلاقي المستحق، الدفعات السابقة، وتفاصيل كل دورة.')}</p>
                                <small>{tr('الطلاب اللي عليهم مبالغ بيظهروا الأول.')}</small>
                            </div>
                        )}
                </section>
            </div>
        </div>
    );
}
