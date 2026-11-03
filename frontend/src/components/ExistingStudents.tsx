import { useState } from 'react';
import { useAll } from '../hooks/useData';
import { t as tr } from '../i18n/translations';
import { ErrorState, Spinner } from './UI';

export function ExistingStudents(
    { selected, onChange, single = false, initiallyOpen = false }: {
        selected: string[];
        onChange: (ids: string[]) => void;
        single?: boolean;
        initiallyOpen?: boolean;
    },
)
{
    const students = useAll('students', { status: 'active' });
    const [search, setSearch] = useState('');
    const [open, setOpen] = useState(initiallyOpen);
    return (
        <details
            className='existing-students'
            open={open}
            onToggle={event => setOpen(event.currentTarget.open)}
        >
            <summary>{tr('اختيار طالب مسجل بالفعل')}{selected.length ? ` (${selected.length})` : ''}</summary>
            <input
                aria-label={tr('ابحث في الطلاب المسجلين')}
                placeholder={tr('اسم الطالب أو رقم الهاتف')}
                value={search}
                onChange={e => setSearch(e.target.value)}
            />
            {students.isPending
                ? <Spinner />
                : students.error
                ? <ErrorState error={students.error} retry={students.refetch} />
                : (
                    <div className='existing-students-list'>
                        {students.data?.filter(s =>
                            `${s.fullName} ${s.phone}`.toLowerCase().includes(search.toLowerCase())
                        ).map(s => (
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
                                    <small>{s.phone}</small>
                                </span>
                            </label>
                        ))}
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
