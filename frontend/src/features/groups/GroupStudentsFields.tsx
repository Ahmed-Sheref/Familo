import { ExistingStudents } from '../../components/ExistingStudents';
import { t as tr } from '../../i18n/translations';
import { RecordField } from '../lesson-register/RecordFields';

export function groupStudents(existing: string[], names: string)
{
    return [
        ...existing.map(student => ({ student })),
        ...names.split('\n').map(name => name.trim()).filter(Boolean).map(fullName => ({ fullName })),
    ];
}

export function GroupStudentsFields({ existing, onExisting, names, onNames, required = false }: {
    existing: string[];
    onExisting: (students: string[]) => void;
    names: string;
    onNames: (names: string) => void;
    required?: boolean;
})
{
    return (
        <section className='group-students-fields' aria-label={tr('طلاب المجموعة')}>
            <h3>{tr('طلاب المجموعة')}</h3>
            <p>{tr('اختار طلاب مسجلين، أو اكتب أسماء طلاب جدد. تقدر تستخدم الاختيارين معًا.')}</p>
            <ExistingStudents selected={existing} onChange={onExisting} initiallyOpen />
            <RecordField label='أسماء طلاب جدد، كل اسم في سطر'>
                <textarea
                    rows={3}
                    maxLength={20000}
                    required={required && !existing.length}
                    value={names}
                    onChange={event => onNames(event.target.value)}
                />
                <small>{tr('تقدر تضيف طلاب تانيين في أي وقت.')}</small>
            </RecordField>
        </section>
    );
}
