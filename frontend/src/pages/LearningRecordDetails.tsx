import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    Check,
    Clock3,
    Plus,
    RotateCcw,
    Settings2,
    Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Empty, ErrorState, Modal, Spinner } from '../components/UI';
import { AddStudentToRecordForm } from '../features/lesson-register/AddStudentToRecordForm';
import { CycleProgress } from '../features/lesson-register/CycleProgress';
import { EditBillingRulesForm } from '../features/lesson-register/EditBillingRulesForm';
import { LessonMark } from '../features/lesson-register/LessonMark';
import { RecordCyclePaymentForm } from '../features/lesson-register/RecordCyclePaymentForm';
import { formatBillingRule } from '../features/lesson-register/RecordFields';
import { RecordLessonForm } from '../features/lesson-register/RecordLessonForm';
import { useLearningRecords } from '../features/lesson-register/useLearningRecords';
import { useAction } from '../hooks/useData';
import { useLanguage } from '../hooks/useLanguage';
import { getLanguage, t as tr } from '../i18n/translations';
import { send } from '../services/api';
import type { RecordData } from '../types/app-types';
import { date, money } from '../utils/format';

export function LearningRecord()
{
    useLanguage();
    const { kind, id } = useParams();
    const path = `/${kind}/${id}`;
    const query = useLearningRecords(path);
    const [lesson, setLesson] = useState(false);
    const [rules, setRules] = useState(false);
    const [adding, setAdding] = useState(false);
    const [history, setHistory] = useState(false);
    const [payment, setPayment] = useState<RecordData>();
    const [undo, setUndo] = useState(false);
    const action = useAction();
    if (query.isPending)
    {
        return <Spinner />;
    }
    if (query.error || !query.data)
    {
        return <ErrorState error={query.error} retry={query.refetch} />;
    }
    const book = query.data;
    const latest =
        [...book.lessons].filter(s => s.notebook && ['completed', 'postponed'].includes(s.status)).sort((
            a,
            b,
        ) => b.createdAt.localeCompare(a.createdAt))[0];
    const entries = (book.lessons as RecordData[]).filter(s => history || !book.notebook || s.notebook);
    const lessons = entries.slice(0, history ? 60 : 6).reverse();
    return (
        <div className='open-notebook'>
            <Link to='/notebooks' className='book-back'>
                <BackArrow />
                {tr('كل السجلات')}
            </Link>
            <div className='book-page-heading'>
                <div>
                    <span className='book-overline'>{book.subject}</span>
                    <h1>{book.name}</h1>
                    <p>{formatBillingRule(book.notebook)}</p>
                </div>
                <div className='book-heading-actions'>
                    <button className='btn secondary' onClick={() => setRules(true)}>
                        <Settings2 size={17} />
                        {tr('نظام الدفع')}
                    </button>
                    <button
                        className='btn primary book-main-action'
                        onClick={() => book.notebook ? setLesson(true) : setRules(true)}
                    >
                        <Plus size={20} />
                        {tr('تسجيل حصة')}
                    </button>
                </div>
            </div>
            {!book.notebook && (
                <div className='book-setup'>
                    <BookOpen size={25} />
                    <div>
                        <strong>{tr('خلّي الحساب بعد عدد الحصص اللي تختاره')}</strong>
                        <p>{tr('حدد عدد الحصص وسعر الدورة.')}</p>
                    </div>
                    <button className='btn primary' onClick={() => setRules(true)}>
                        {tr('تحديد نظام الدفع')}
                    </button>
                </div>
            )}
            <section className='notebook-paper'>
                <div className='notebook-paper-heading'>
                    <h2>
                        <BookOpen size={21} />
                        {tr('الحضور والحصص')}
                    </h2>
                    {kind === 'group' && (
                        <button className='book-text-button' onClick={() => setAdding(true)}>
                            <Plus size={17} />
                            {tr('إضافة طالب')}
                        </button>
                    )}
                </div>
                <div
                    className='notebook-grid-wrap'
                    tabIndex={0}
                    aria-label={tr('جدول الحصص، يمكن تمريره أفقيًا')}
                >
                    <table className='notebook-grid'>
                        <thead>
                            <tr>
                                <th>{tr('الطالب')}</th>
                                {lessons.map(s => (
                                    <th key={s._id}>
                                        <span>{date(s.startsAt).replace(/\s+[\d٠-٩]{4}$/, '')}</span>
                                        <small>
                                            {s.status === 'postponed'
                                                ? tr('مؤجلة')
                                                : s.replaces || s.makeupOf
                                                ? tr('تعويضية')
                                                : tr('حصة')}
                                        </small>
                                    </th>
                                ))}
                                <th className='progress-heading'>{tr('الدورة الحالية')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {book.members.map((member: RecordData) => (
                                <tr key={member._id}>
                                    <th>
                                        <Link
                                            className='text-link'
                                            to={`/collection?student=${member.student._id}`}
                                        >
                                            {member.student.fullName}
                                        </Link>
                                        <div className='mobile-cycle'>
                                            <CycleProgress member={member} />
                                        </div>
                                        {member.student.phone && (
                                            <small dir='ltr'>{member.student.phone}</small>
                                        )}
                                    </th>
                                    {lessons.map(s => (
                                        <td key={s._id}>
                                            <LessonMark lesson={s} enrollment={member._id} />
                                        </td>
                                    ))}
                                    <td>
                                        <CycleProgress member={member} />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {!book.members.length && <Empty text={tr('ضيف أول طالب للمجموعة')} />}
                </div>
                {!lessons.length && (
                    <p className='book-no-lessons'>
                        {tr('أول حصة هتظهر هنا. اضغط «تسجيل حصة» وعلّم على الحضور.')}
                    </p>
                )}
                <div className='book-legend'>
                    <span>
                        <i className='lesson-mark mark-present'>
                            <Check size={14} />
                        </i>
                        {tr('حاضر')}
                    </span>
                    <span>
                        <i className='lesson-mark mark-absent'>—</i>
                        {tr('غائب، لا يُحتسب')}
                    </span>
                    <span>
                        <i className='lesson-mark mark-postponed'>
                            <Clock3 size={14} />
                        </i>
                        {tr('مؤجلة')}
                    </span>
                    <span>
                        <i className='lesson-mark mark-makeup'>
                            <RotateCcw size={14} />
                        </i>
                        {tr('تعويضية')}
                    </span>
                </div>
                {(book.lessons.length > 6 || entries.length < book.lessons.length) && (
                    <button
                        className='book-history-toggle'
                        onClick={() => setHistory(!history)}
                    >
                        {history ? tr('عرض آخر ٦ حصص') : tr('عرض الحصص السابقة')}
                    </button>
                )}
                {latest && (
                    <button className='book-history-toggle' onClick={() => setUndo(true)}>
                        {tr('تصحيح آخر حصة')}
                    </button>
                )}
            </section>
            <section className='book-collection'>
                <div className='book-section-heading'>
                    <h2>
                        <Wallet size={21} />
                        {tr('الحساب')}
                    </h2>
                    <p>{tr('المستحق يظهر بعد اكتمال الدورة. تقدر تسجّل دفعة كاملة أو جزء منها.')}</p>
                </div>
                {book.members.filter((m: RecordData) => m.outstanding > 0).map((member: RecordData) => (
                    <div className='book-money-row' key={member._id}>
                        <div>
                            <strong>{member.student.fullName}</strong>
                            <small>{tr('المتبقي عليه')}</small>
                        </div>
                        <strong className='book-amount'>{money(member.outstanding)}</strong>
                        <button
                            className='btn secondary'
                            onClick={() =>
                                setPayment(member.invoices[0])}
                        >
                            {tr('استلمت دفعة')}
                        </button>
                    </div>
                ))}
                {!book.members.some((m: RecordData) => m.outstanding > 0) && (
                    <p className='book-all-clear'>
                        <Check size={20} />
                        {tr('مفيش مبالغ مطلوبة دلوقتي.')}
                    </p>
                )}
            </section>
            {lesson && <RecordLessonForm book={book} path={path} onClose={() => setLesson(false)} />}
            {rules && <EditBillingRulesForm book={book} path={path} onClose={() => setRules(false)} />}
            {adding && <AddStudentToRecordForm path={path} onClose={() => setAdding(false)} />}
            {payment && <RecordCyclePaymentForm invoice={payment} onClose={() => setPayment(undefined)} />}
            {undo && (
                <Modal title={tr('تصحيح آخر حصة')} onClose={() => setUndo(false)}>
                    <div className='book-undo'>
                        <p>
                            {tr('هنلغي علامات آخر حصة ونرجع عدّادها، وبعدها تقدر تسجّلها صح. لو الدورة اتدفع منها، التراجع مش متاح.')}
                        </p>
                        <button
                            className='btn secondary'
                            disabled={action.busy}
                            onClick={async () =>
                            {
                                if (
                                    await action.run(() =>
                                        send(`/notebooks${path}/lessons/${latest._id}/undo`, 'POST')
                                    )
                                )
                                {
                                    setUndo(false);
                                }
                            }}
                        >
                            {tr('التراجع عن آخر حصة')}
                        </button>
                    </div>
                </Modal>
            )}
        </div>
    );
}

export function BackArrow()
{
    return getLanguage() === 'ar' ? <ArrowRight size={18} /> : <ArrowLeft size={18} />;
}
