import { useState } from 'react';
import { useAll } from '../hooks/useData';
import { t as tr } from '../i18n/translations';
import { number } from '../utils/format';
import { ErrorState, SearchInput, Spinner } from './UI';

export function ExistingStudents(
    { selected, onChange, single = false, initiallyOpen = false, excluded = [] }: {
        selected: string[];
        onChange: (ids: string[]) => void;
        single?: boolean;
        initiallyOpen?: boolean;
        excluded?: string[];
    },
)
{
    const [search, setSearch] = useState('');
    const [open, setOpen] = useState(initiallyOpen);
    const students = useAll('students', { status: 'active' }, open);
    const query = search.trim().toLowerCase();
    const matches = (students.data ?? []).filter(student =>
        !excluded.includes(student._id)
        && `${student.fullName} ${student.phone ?? ''}`.toLowerCase().includes(query)
    );
    return (
        <details
            className='existing-students'
            open={open}
            onToggle={event => setOpen(event.currentTarget.open)}
        >
            <summary>
                {tr('اختيار طالب مسجل بالفعل')}
                {selected.length ? ` (${number(selected.length)})` : ''}
            </summary>
            <SearchInput
                ariaLabel={tr('ابحث في الطلاب المسجلين')}
                placeholder={tr('اسم الطالب أو رقم الهاتف')}
                value={search}
                onChange={setSearch}
            />
            {students.isPending
                ? <Spinner />
                : students.error
                ? <ErrorState error={students.error} retry={students.refetch} />
                : (
                    <div className='existing-students-list'>
                        {matches.map(s => (
                            <label key={s._id}>
                                <input
                                    type='checkbox'
                                    checked={selected.includes(s._id)}
                                    onChange={e =>
                                        onChange(
                                            e.target.checked
                                                ? single ? [s._id] : [...selected, s._id]
                                                : selected.filter(id => id !== s._id),
                                        )}
                                />
                                <span>
                                    {s.fullName}
                                    {s.phone && <small dir='ltr'>{s.phone}</small>}
                                </span>
                            </label>
                        ))}
                        {!matches.length && (
                            <p className='existing-students-empty' role='status'>
                                {tr(
                                    query
                                        ? 'لا توجد نتائج'
                                        : excluded.length
                                        ? 'كل الطلاب المسجلين مضافون للمجموعة'
                                        : 'لا يوجد طلاب مسجلون بعد',
                                )}
                            </p>
                        )}
                    </div>
                )}
            {selected.length > 0 && (
                <button type='button' className='text-link' onClick={() => onChange([])}>
                    {tr('إلغاء الاختيار')}
                </button>
            )}
        </details>
    );
}
