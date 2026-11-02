import { DateTime } from 'luxon';
import { useState } from 'react';
import { DatePicker } from '../../components/DatePicker';
import { useAll } from '../../hooks/useData';
import { t as tr } from '../../i18n/translations';
import type { ReportFilters } from './report-period';

export function ReportFilterForm(
    { value, onApply, onClose }: {
        value: ReportFilters;
        onApply: (value: ReportFilters) => void;
        onClose: () => void;
    },
)
{
    const [draft, setDraft] = useState(value);
    const [error, setError] = useState('');
    const students = useAll('students');
    const groups = useAll('groups');
    return (
        <form
            className='report-filter-panel'
            onSubmit={event =>
            {
                event.preventDefault();
                const from = DateTime.fromISO(draft.from);
                const to = DateTime.fromISO(draft.to);
                if (!from.isValid || !to.isValid || from > to || to.diff(from, 'days').days > 1098)
                {
                    setError(tr('اختر فترة صحيحة لا تتجاوز ثلاث سنوات'));
                    return;
                }
                onApply(draft);
            }}
        >
            <label className='book-field'>
                <span>{tr('من تاريخ')}</span>
                <DatePicker
                    required
                    aria-label={tr('من تاريخ')}
                    value={draft.from}
                    onChange={from => setDraft({ ...draft, from })}
                />
            </label>
            <label className='book-field'>
                <span>{tr('إلى تاريخ')}</span>
                <DatePicker
                    required
                    aria-label={tr('إلى تاريخ')}
                    value={draft.to}
                    min={draft.from}
                    onChange={to => setDraft({ ...draft, to })}
                />
            </label>
            <label className='book-field'>
                <span>{tr('الطالب')}</span>
                <select
                    aria-label={tr('تصفية حسب الطالب')}
                    value={draft.student}
                    onChange={event =>
                        setDraft(
                            {
                                ...draft,
                                student: event.target.value,
                                studentName:
                                    students.data?.find(student => student._id === event.target.value)
                                        ?.fullName ?? '',
                            },
                        )}
                >
                    <option value=''>{tr('كل الطلاب')}</option>
                    {students.data?.map(student => (
                        <option key={student._id} value={student._id}>{student.fullName}</option>
                    ))}
                </select>
            </label>
            <label className='book-field'>
                <span>{tr('المجموعة')}</span>
                <select
                    aria-label={tr('تصفية حسب المجموعة')}
                    value={draft.group}
                    onChange={event =>
                        setDraft(
                            {
                                ...draft,
                                group: event.target.value,
                                groupName: groups.data?.find(group => group._id === event.target.value)?.name
                                    ?? '',
                            },
                        )}
                >
                    <option value=''>{tr('كل المجموعات')}</option>
                    {groups.data?.map(group => <option key={group._id} value={group._id}>{group.name}
                    </option>)}
                </select>
            </label>
            {error && <p className='inline-error' role='alert'>{error}</p>}
            <div className='report-filter-actions'>
                <button className='btn primary'>{tr('عرض النتائج')}</button>
                <button type='button' className='btn secondary' onClick={onClose}>{tr('إغلاق')}</button>
            </div>
        </form>
    );
}
