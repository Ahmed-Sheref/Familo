import { getLanguage, t as tr } from '../../i18n/translations';
import { apiHeaders, queryString } from '../../services/api';

export async function downloadReport(filters: Record<string, unknown>, type: string, from: string)
{
    const response = await fetch(
        `/api/reports${queryString({ ...filters, export: type, language: getLanguage() })}`,
        { credentials: 'include', headers: apiHeaders() },
    );
    if (!response.ok)
    {
        throw new Error(tr('تعذر تصدير التقرير'));
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = `familo-${type}-${from}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
