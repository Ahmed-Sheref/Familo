import { t as tr } from '../i18n/translations';
import type { ApiResponse, RecordData } from '../types/app-types';
export class ApiError extends Error
{
    constructor(
        message: string,
        public code: string,
        public status: number,
    )
    {
        super(message);
    }
}
export function apiHeaders()
{
    const embeddedPreview = import.meta.env.DEV && window.top !== window.self
        && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
    return (
        {
            'Content-Type': 'application/json',
            'X-Requested-With': 'Daftar',
            ...(embeddedPreview ? { 'X-Familo-Preview': '1' } : {}),
        }
    );
}
export async function api<T = RecordData>(
    path: string,
    options: RequestInit = {},
): Promise<ApiResponse<T>>
{
    const response = await fetch(`/api${path}`,
    {
        ...options,
        credentials: 'include',
        headers: { ...apiHeaders(), ...options.headers },
    }).catch(() =>
    {
        throw new ApiError(tr('تعذر الاتصال بالخادم'), 'NETWORK_ERROR', 0);
    });
    const body = await response.json().catch(() => null);
    if (!response.ok)
    {
        const fields = body?.error?.details?.fieldErrors;
        const detail = fields
            ? Object.values(fields).flat().filter((value): value is string => typeof value === 'string').map(
                value => tr(value),
            ).join(tr('، '))
            : '';
        if (response.status === 401 && path !== '/auth/login' && path !== '/auth/me')
        {
            window.dispatchEvent(new Event('session-expired'));
        }
        throw new ApiError(
            detail || tr(body?.error?.message || tr('تعذر الاتصال بالخادم')),
            body?.error?.code ?? 'NETWORK_ERROR',
            response.status,
        );
    }
    return body;
}
export const send = <T = RecordData>(path: string, method: string, data?: unknown) =>
    api<T>(path, { method, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
export function queryString(values: Record<string, unknown>)
{
    const params = new URLSearchParams();
    Object.entries(values).forEach(([key, value]) =>
    {
        if (value !== undefined && value !== null && value !== '')
        {
            params.set(key, String(value));
        }
    });
    return params.size ? `?${params}` : '';
}
export async function allRecords(
    path: string,
    filters: Record<string, unknown> = {},
): Promise<RecordData[]>
{
    const first = await api<RecordData[]>(
        `${path}${queryString({ ...filters, page: 1, limit: 100 })}`,
    );
    const records = [...first.data];
    for (let page = 2; page <= (first.meta?.pages ?? 1); page++)
    {
        records.push(
            ...(await api<RecordData[]>(`${path}${queryString({ ...filters, page, limit: 100 })}`)).data,
        );
    }
    return records;
}
