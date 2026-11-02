import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, History, Upload } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '../context/ToastContext';
import { useAction } from '../hooks/useData';
import { t as tr } from '../i18n/translations';
import { api, send } from '../services/api';
import type { RecordData } from '../types/app-types';
import { date } from '../utils/format';
import { ErrorState, Modal } from './UI';

export function Backups()
{
    const list = useQuery(
        { queryKey: ['backups'], queryFn: async () => (await api<RecordData[]>('/backups')).data },
    );
    const [snapshot, setSnapshot] = useState<RecordData>();
    const [preview, setPreview] = useState<RecordData>();
    const [confirmed, setConfirmed] = useState(false);
    const action = useAction();
    const toast = useToast();
    const client = useQueryClient();
    const review = async (value: RecordData) =>
    {
        const result = await send('/backups/preview', 'POST', value);
        setSnapshot(value);
        setPreview(result.data);
        setConfirmed(false);
    };
    return (
        <section className='panel padded backup-settings'>
            <div className='settings-icon'>
                <History />
            </div>
            <h2>{tr('النسخ الاحتياطي')}</h2>
            <p className='muted'>
                {tr('نسخة تلقائية كل يوم أثناء تشغيل الخادم، مع الاحتفاظ بآخر ١٤ نسخة. حمّل نسخة لجهاز آخر للاحتفاظ بها.')}
            </p>
            <div className='follow-up-actions'>
                <button
                    className='btn secondary'
                    disabled={action.busy}
                    onClick={() =>
                        void action.run(async () =>
                        {
                            const result = await api('/backups/export');
                            const link = document.createElement('a');
                            link.href = URL.createObjectURL(
                                new Blob([JSON.stringify(result.data, null, 4)],
                                {
                                    type: 'application/json',
                                }),
                            );
                            link.download = `familo-${new Date().toISOString().slice(0, 10)}.json`;
                            link.click();
                            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
                        }, tr('تم تجهيز النسخة'))}
                >
                    <Download size={17} />
                    {tr('تحميل نسخة')}
                </button>
                <button
                    className='btn secondary'
                    disabled={action.busy}
                    onClick={() => void action.run(() => send('/backups', 'POST'), tr('تم حفظ نسخة محلية'))}
                >
                    {tr('حفظ نسخة الآن')}
                </button>
                <label className='btn secondary backup-upload'>
                    <Upload size={17} />
                    {tr('استعادة من ملف')}
                    <input
                        type='file'
                        accept='.json,application/json'
                        disabled={action.busy}
                        onChange={async e =>
                        {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file)
                            {
                                return;
                            }
                            if (file.size > 20 * 1024 * 1024)
                            {
                                toast(tr('حجم النسخة أكبر من ٢٠ ميجابايت'), true);
                                return;
                            }
                            await action.run(
                                async () => review(JSON.parse(await file.text())),
                                tr('راجع تفاصيل النسخة قبل الاستعادة'),
                            );
                        }}
                    />
                </label>
            </div>
            {list.error && <ErrorState error={list.error} retry={list.refetch} />}
            <details className='backup-history'>
                <summary>{tr('النسخ المحفوظة على هذا الجهاز')} ({list.data?.length ?? 0})</summary>
                {list.data?.map(b => (
                    <div className='backup-history-row' key={b.name}>
                        <span>{date(b.createdAt)}</span>
                        <button
                            className='text-link'
                            disabled={action.busy}
                            onClick={() =>
                                void action.run(
                                    async () =>
                                        review(
                                            (await api(`/backups/file/${encodeURIComponent(b.name)}`)).data,
                                        ),
                                    tr('راجع تفاصيل النسخة قبل الاستعادة'),
                                )}
                        >
                            {tr('مراجعة للاستعادة')}
                        </button>
                    </div>
                ))}
            </details>
            {preview && snapshot && (
                <Modal
                    title={tr('مراجعة استعادة النسخة')}
                    onClose={() => setPreview(undefined)}
                >
                    <div className='book-form'>
                        <p>{tr('تاريخ النسخة')}: {date(preview.createdAt, undefined, true)}</p>
                        <p>{tr('عدد الطلاب')}: {preview.students} · {tr('الحصص')}: {preview.lessons}</p>
                        <p className='book-inline-note'>
                            {tr('الاستعادة تستبدل بيانات مساحتك الحالية. سنحفظ نسخة من بياناتك الحالية قبل الاستعادة. حساب الدخول يظل كما هو.')}
                        </p>
                        <label className='schedule-repeat'>
                            <input
                                type='checkbox'
                                checked={confirmed}
                                onChange={e => setConfirmed(e.target.checked)}
                            />
                            {tr('أوافق على استبدال بيانات المساحة بهذه النسخة')}
                        </label>
                        <button
                            className='btn primary'
                            disabled={!confirmed || action.busy}
                            onClick={async () =>
                            {
                                if (
                                    await action.run(() =>
                                        send('/backups/restore', 'POST',
                                        {
                                            snapshot,
                                            confirmation: 'RESTORE',
                                        }), tr('تمت استعادة البيانات'))
                                )
                                {
                                    setPreview(undefined);
                                    await client.invalidateQueries();
                                }
                            }}
                        >
                            {tr('استعادة البيانات')}
                        </button>
                    </div>
                </Modal>
            )}
        </section>
    );
}
