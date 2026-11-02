import { Check, Clock3 } from 'lucide-react';
import { useState } from 'react';
import { DatePicker } from '../../components/DatePicker';
import { SubjectFields, subjectValues } from '../../components/SubjectFields';
import { Modal } from '../../components/UI';
import { useAttendanceFeedback } from '../../context/AttendanceFeedbackContext';
import { useAction, useSettings } from '../../hooks/useData';
import { t as tr } from '../../i18n/translations';
import { send } from '../../services/api';
import type { RecordData } from '../../types/app-types';
import { date, localInput, number, refId, toISO } from '../../utils/format';
import { DEFAULT_TIMEZONE } from '../../utils/timezone';
import { FormActions, RecordField } from './RecordFields';

export function RecordLessonForm(
    { book, path, onClose }: { book: RecordData; path: string; onClose: () => void; },
)
{
    const action = useAction();
    const { data: settings } = useSettings();
    const zone = settings?.timezone ?? DEFAULT_TIMEZONE;
    const showReceipt = useAttendanceFeedback();
    const [kind, setKind] = useState('normal');
    const [subjects, setSubjects] = useState<string[]>(
        book.subjects?.length ? book.subjects : [book.subject],
    );
    const [duration, setDuration] = useState('60');
    const [at, setAt] = useState(localInput(undefined, zone));
    const [replaces, setReplaces] = useState('');
    const [notes, setNotes] = useState('');
    const [statuses, setStatuses] = useState<Record<string, string>>({});
    const [requestKey] = useState(() => crypto.randomUUID());
    const originals = book.lessons.filter((s: RecordData) =>
        s.notebook && !book.lessons.some((m: RecordData) =>
            refId(m.replaces) === s._id && m.status === 'completed'
        ) && (s.status === 'postponed' || s.rows.some((r: RecordData) =>
            ['absent', 'excused'].includes(r.status)
        ))
    );
    return (
        <Modal title={tr('تسجيل حصة')} onClose={onClose}>
            <form
                className='book-form'
                onSubmit={async e =>
                {
                    e.preventDefault();
                    if (
                        await action.run(async () =>
                        {
                            const result = await send(`/notebooks${path}/lessons`, 'POST',
                            {
                                startsAt: toISO(at, zone),
                                subjects: subjectValues(subjects),
                                duration: Number(duration),
                                status: kind === 'postponed' ? 'postponed' : 'completed',
                                ...(kind === 'makeup' ? { replaces } : {}),
                                notes,
                                rows: book.members.map((m: RecordData) => (
                                    { enrollment: m._id, status: statuses[m._id] ?? 'present' }
                                )),
                                requestKey,
                            });
                            showReceipt(result.data.attendanceReceipt);
                        }, null)
                    )
                    {
                        onClose();
                    }
                }}
            >
                <div className='book-segment' role='group' aria-label={tr('نوع الحصة')}>
                    {[['normal', 'حصة عادية'], ['postponed', 'مؤجلة'], ['makeup', 'تعويضية']].map((
                        [value, label],
                    ) => (
                        <button
                            key={value}
                            type='button'
                            aria-pressed={kind === value}
                            onClick={() => setKind(value)}
                        >
                            {tr(label)}
                        </button>
                    ))}
                </div>
                <SubjectFields value={subjects} onChange={setSubjects} />
                <RecordField label='مدة الحصة'>
                    <select value={duration} onChange={e => setDuration(e.target.value)}>
                        {[30, 45, 60, 90, 120, 180].map(minutes => (
                            <option key={minutes} value={minutes}>
                                {tr('{0} دقيقة', { 0: number(minutes) })}
                            </option>
                        ))}
                    </select>
                </RecordField>
                <RecordField label='تاريخ الحصة ووقتها'>
                    <DatePicker
                        type='datetime-local'
                        required
                        value={at}
                        onChange={setAt}
                    />
                </RecordField>
                {kind === 'makeup' && (
                    <RecordField label='تعويض عن أي حصة؟'>
                        <select required value={replaces} onChange={e => setReplaces(e.target.value)}>
                            <option value=''>{tr('اختار الحصة الأصلية')}</option>
                            {originals.map((s: RecordData) => (
                                <option value={s._id} key={s._id}>
                                    {date(s.startsAt, zone, true)} ·{' '}
                                    {s.status === 'postponed' ? tr('مؤجلة') : tr('فيها غياب')}
                                </option>
                            ))}
                        </select>
                        <small>{tr('اللي اتحسبت له الحصة الأصلية، التعويض مش هيتحسب له مرة تانية.')}</small>
                    </RecordField>
                )}
                {kind === 'postponed'
                    ? (
                        <p className='book-postpone-note'>
                            <Clock3 size={23} />
                            {tr('المؤجلة لا تُحتسب. لما تتعمل، سجّلها تعويضية واختار الحصة دي.')}
                        </p>
                    )
                    : (
                        <div className='book-attendance-list'>
                            {book.members.map((m: RecordData) => (
                                <div key={m._id}>
                                    <strong>{m.student.fullName}</strong>
                                    <div
                                        role='group'
                                        aria-label={m.student.fullName}
                                        className='attendance-choice'
                                    >
                                        {[['present', 'حاضر'], ['absent', 'غائب']].map(([value, label]) => (
                                            <button
                                                type='button'
                                                key={value}
                                                aria-pressed={(statuses[m._id] ?? 'present') === value}
                                                onClick={() => setStatuses({ ...statuses, [m._id]: value })}
                                            >
                                                {value === 'present' && <Check size={16} />}
                                                {tr(label)}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                <details className='book-note-details'>
                    <summary>{tr('إضافة ملاحظة (اختياري)')}</summary>
                    <textarea
                        aria-label={tr('ملاحظات الحصة')}
                        value={notes}
                        maxLength={5000}
                        onChange={e => setNotes(e.target.value)}
                        rows={2}
                    />
                </details>
                <p className='book-inline-note'>
                    {tr('راجع العلامات قبل الحفظ؛ الحصة المحفوظة تدخل في الحساب.')}
                </p>
                <FormActions busy={action.busy} onClose={onClose} label='حفظ الحصة' />
            </form>
        </Modal>
    );
}
