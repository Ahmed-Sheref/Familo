import { ArrowLeft, BookOpen, Plus, Search, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Empty, ErrorState, Spinner } from '../components/UI';
import { CreateLearningRecordForm } from '../features/lesson-register/CreateLearningRecordForm';
import { formatBillingRule } from '../features/lesson-register/RecordFields';
import { useLearningRecords } from '../features/lesson-register/useLearningRecords';
import { useLanguage } from '../hooks/useLanguage';
import { t as tr } from '../i18n/translations';
import type { RecordData } from '../types/app-types';
import { number } from '../utils/format';

export function LessonRegister()
{
    useLanguage();
    const query = useLearningRecords();
    const [search, setSearch] = useState('');
    const [tab, setTab] = useState('group');
    const [creating, setCreating] = useState(false);
    if (query.isPending)
    {
        return <Spinner />;
    }
    if (query.error || !query.data)
    {
        return <ErrorState error={query.error} retry={query.refetch} />;
    }
    const books = query.data.books as RecordData[];
    const visible = books.filter(b =>
        b.kind === tab
        && `${b.name} ${b.subject} ${b.members.map((m: RecordData) => m.student.fullName).join(' ')}`
            .toLowerCase().includes(search.toLowerCase())
    );
    return (
        <div className='book-home'>
            <div className='book-page-heading'>
                <div>
                    <h1>{tr('سجل الحصص')}</h1>
                    <p>{tr('اختر مجموعة أو طالبًا لعرض الحصص والحضور.')}</p>
                </div>
                <button className='btn primary book-main-action' onClick={() => setCreating(true)}>
                    <Plus size={21} />
                    {tr('إضافة مجموعة أو طالب')}
                </button>
            </div>
            <div className='book-toolbar'>
                <div className='book-tabs' role='tablist' aria-label={tr('نوع الدروس')}>
                    <button role='tab' aria-selected={tab === 'group'} onClick={() => setTab('group')}>
                        {tr('المجموعات')} <span>{number(books.filter(b => b.kind === 'group').length)}</span>
                    </button>
                    <button
                        role='tab'
                        aria-selected={tab === 'individual'}
                        onClick={() => setTab('individual')}
                    >
                        {tr('الدروس الفردية')}{' '}
                        <span>{number(books.filter(b => b.kind === 'individual').length)}</span>
                    </button>
                </div>
                <label className='book-search'>
                    <Search size={19} />
                    <input
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        placeholder={tr('اسم الطالب أو المجموعة')}
                        aria-label={tr('ابحث في سجل الحصص')}
                    />
                </label>
            </div>
            {visible.length
                ? (
                    <div className='book-shelf'>
                        {visible.map((book, index) =>
                        {
                            const due = book.members.reduce(
                                (sum: number, m: RecordData) => sum + m.outstanding,
                                0,
                            );
                            return (
                                <Link
                                    to={`/notebooks/${book.kind}/${book._id}`}
                                    key={book._id}
                                    className={`book-cover cover-${index % 3}`}
                                >
                                    <div className='book-cover-top'>
                                        <span className='book-cover-icon'>
                                            {book.kind === 'group'
                                                ? <Users size={26} />
                                                : <BookOpen size={26} />}
                                        </span>
                                        <span>{tr('سجل حضور')}</span>
                                    </div>
                                    <h2>{book.name}</h2>
                                    <p className='book-subject'>{book.subject}</p>
                                    <div className='book-cover-meta'>
                                        <span>{tr('{0} طلاب', { 0: number(book.members.length) })}</span>
                                        <span>{formatBillingRule(book.notebook)}</span>
                                    </div>
                                    <div className='book-cover-bottom'>
                                        <strong>
                                            {tr('عرض الحصص')}{' '}
                                            <ArrowLeft size={18} className='forward-arrow' />
                                        </strong>
                                        {due > 0 && (
                                            <span className='book-due-dot'>{tr('فيه مبلغ للتحصيل')}</span>
                                        )}
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                )
                : (
                    <Empty
                        text={search ? tr('لا توجد نتائج') : tr('أضف أول مجموعة أو طالب')}
                        detail={tr('أضف مجموعة أو طالبًا وحدد عدد الحصص وسعر الدورة.')}
                        action={
                            <button
                                className='btn primary'
                                onClick={() => setCreating(true)}
                            >
                                <Plus size={18} />
                                {tr('إضافة مجموعة أو طالب')}
                            </button>
                        }
                    />
                )}
            {creating && <CreateLearningRecordForm onClose={() => setCreating(false)} initialKind={tab} />}
        </div>
    );
}
