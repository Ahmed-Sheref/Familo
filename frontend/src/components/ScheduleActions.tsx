import { MoreHorizontal } from 'lucide-react';
import { DateTime } from 'luxon';
import { useRef, useState } from 'react';
import { useAction } from '../hooks/useData';
import { t as tr } from '../i18n/translations';
import { send } from '../services/api';
import type { RecordData } from '../types/app-types';
import { date, refId, toISO } from '../utils/format';
import { DatePicker } from './DatePicker';
import { Modal } from './UI';

type LessonAction = '' | 'postponed' | 'cancelled' | 'makeup';
export function ScheduleActions({ lesson, zone, onDone, onNavigate, compact = false }: {
    lesson: RecordData;
    zone: string;
    onDone: () => void;
    onNavigate?: (day: string) => void;
    compact?: boolean;
})
{
    const [mode, setMode] = useState<LessonAction>('');
    const [scope, setScope] = useState('single');
    const [reason, setReason] = useState('');
    const [later, setLater] = useState(false);
    const [at, setAt] = useState(() =>
        DateTime.fromISO(lesson.startsAt).setZone(zone).plus({ days: 1 }).toFormat("yyyy-MM-dd'T'HH:mm")
    );
    const [key] = useState(() => crypto.randomUUID());
    const menu = useRef<HTMLDetailsElement>(null);
    const action = useAction();
    if (!lesson.notebook || lesson.status === 'cancelled')
    {
        return null;
    }
    const choose = (value: LessonAction) =>
    {
        if (menu.current)
        {
            menu.current.open = false;
        }
        setMode(value);
    };
    const buttons = (
        <>
            {lesson.status === 'scheduled' && (
                <>
                    <button type='button' className='text-link' onClick={() => choose('postponed')}>
                        {tr('تأجيل الحصة')}
                    </button>
                    <button
                        type='button'
                        className='text-link text-warning'
                        onClick={() => choose('cancelled')}
                    >
                        {tr('إلغاء الحصة')}
                    </button>
                </>
            )}
            {['postponed', 'completed'].includes(lesson.status) && !lesson.replacement && (
                <button
                    type='button'
                    className='text-link'
                    onClick={() => choose('makeup')}
                >
                    {tr('حصة تعويضية')}
                </button>
            )}
        </>
    );
    const hasActions = lesson.status === 'scheduled' || !lesson.replacement;
    return (
        <div className={`schedule-secondary-actions ${compact ? 'is-compact' : ''}`}>
            {compact && hasActions
                ? (
                    <details className='schedule-actions-menu' ref={menu}>
                        <summary>
                            <MoreHorizontal size={17} />
                            {tr('خيارات الحصة')}
                        </summary>
                        <div className='schedule-actions-dropdown'>{buttons}</div>
                    </details>
                )
                : !compact && buttons}
            {lesson.replacement && (
                <div className='replacement-time'>
                    <span>{tr('الموعد البديل')}: {date(lesson.replacement.startsAt, zone, true)}</span>
                    {onNavigate && (
                        <button
                            type='button'
                            className='text-link'
                            onClick={() =>
                                onNavigate(
                                    DateTime.fromISO(lesson.replacement.startsAt).setZone(zone).toISODate()!,
                                )}
                        >
                            {tr('عرض الموعد الجديد')}
                        </button>
                    )}
                </div>
            )}
            {mode && (
                <Modal
                    title={tr(
                        mode === 'makeup'
                            ? 'حصة تعويضية'
                            : mode === 'postponed'
                            ? 'تأجيل الحصة'
                            : 'إلغاء الحصة',
                    )}
                    onClose={() => setMode('')}
                >
                    <form
                        className='book-form'
                        onSubmit={async event =>
                        {
                            event.preventDefault();
                            const result = await action.run(() =>
                                mode === 'makeup'
                                    ? send('/notebook-schedule', 'POST',
                                    {
                                        kind: lesson.type,
                                        book: refId(
                                            lesson.type === 'group' ? lesson.group : lesson.enrollment,
                                        ),
                                        startsAt: toISO(at, zone),
                                        duration: (new Date(lesson.endsAt).getTime()
                                            - new Date(lesson.startsAt).getTime()) / 60000,
                                        subjects: lesson.subjects?.length
                                            ? lesson.subjects
                                            : [lesson.subject],
                                        repeatWeeks: 1,
                                        replaces: lesson._id,
                                        requestKey: key,
                                    })
                                    : send(`/notebook-schedule/${lesson._id}/status`, 'POST',
                                    {
                                        status: mode,
                                        scope,
                                        expectedRevision: lesson.revision ?? 0,
                                        reason,
                                        ...(mode === 'postponed' && !later
                                            ? { rescheduledAt: toISO(at, zone) }
                                            : {}),
                                    })
                            );
                            if (result)
                            {
                                setMode('');
                                onDone();
                            }
                        }}
                    >
                        {(mode === 'postponed' && !later || mode === 'makeup') && (
                            <label className='book-field'>
                                <span>{tr(mode === 'postponed' ? 'الموعد الجديد' : 'موعد التعويض')}</span>
                                <DatePicker
                                    aria-label={tr(mode === 'postponed' ? 'الموعد الجديد' : 'موعد التعويض')}
                                    type='datetime-local'
                                    required
                                    value={at}
                                    onChange={setAt}
                                />
                            </label>
                        )}
                        {mode === 'postponed' && (
                            <label className='schedule-repeat'>
                                <input
                                    type='checkbox'
                                    checked={later}
                                    onChange={event => setLater(event.target.checked)}
                                />
                                {tr('سأحدد الموعد لاحقًا')}
                            </label>
                        )}
                        {mode !== 'makeup' && (
                            <>
                                {lesson.recurrenceId && (
                                    <label className='book-field'>
                                        <span>{tr('تطبيق التعديل على')}</span>
                                        <select
                                            aria-label={tr('تطبيق التعديل على')}
                                            value={scope}
                                            onChange={event => setScope(event.target.value)}
                                        >
                                            <option value='single'>{tr('هذه الحصة فقط')}</option>
                                            <option value='following'>
                                                {tr('هذه الحصة والحصص التالية')}
                                            </option>
                                        </select>
                                    </label>
                                )}
                                <label className='book-field'>
                                    <span>{tr('السبب (اختياري)')}</span>
                                    <textarea
                                        aria-label={tr('السبب (اختياري)')}
                                        maxLength={500}
                                        rows={2}
                                        value={reason}
                                        onChange={event => setReason(event.target.value)}
                                    />
                                </label>
                            </>
                        )}
                        <div className='book-form-actions'>
                            <button className='btn primary' disabled={action.busy}>
                                {tr(mode === 'postponed' && !later ? 'حفظ التأجيل والموعد الجديد' : 'تأكيد')}
                            </button>
                            <button type='button' className='btn secondary' onClick={() => setMode('')}>
                                {tr('رجوع')}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}
        </div>
    );
}
