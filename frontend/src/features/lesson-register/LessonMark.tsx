import { Check, Clock3, RotateCcw } from 'lucide-react';
import { t as tr } from '../../i18n/translations';
import type { RecordData } from '../../types/app-types';
import { refId } from '../../utils/format';

export function LessonMark({ lesson, enrollment }: { lesson: RecordData; enrollment: string; })
{
    const row = lesson.rows.find((a: RecordData) => refId(a.enrollment) === enrollment);
    const status = lesson.status === 'cancelled'
        ? 'cancelled'
        : lesson.status === 'postponed'
        ? 'postponed'
        : row?.status ?? 'pending';
    const makeup = Boolean(lesson.replaces || lesson.makeupOf) && ['present', 'late'].includes(status);
    const text = status === 'cancelled'
        ? 'ملغاة'
        : status === 'postponed'
        ? 'مؤجلة'
        : makeup
        ? 'تعويضية'
        : ['present', 'late'].includes(status)
        ? 'حاضر'
        : ['absent', 'excused'].includes(status)
        ? row?.deduct ? 'غائب، محسوبة' : 'غائب، لا يُحتسب'
        : 'لم يُسجّل';
    return (
        <span
            className={`lesson-mark mark-${makeup ? 'makeup' : status}`}
            role='img'
            aria-label={tr(text)}
            title={tr(text)}
        >
            {status === 'postponed'
                ? <Clock3 size={18} />
                : makeup
                ? <RotateCcw size={18} />
                : ['present', 'late'].includes(status)
                ? <Check size={20} strokeWidth={2.5} />
                : status === 'pending'
                ? '·'
                : '—'}
        </span>
    );
}
