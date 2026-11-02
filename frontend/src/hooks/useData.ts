import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { t as tr } from '../i18n/translations';
import { allRecords, api, queryString } from '../services/api';
import type { RecordData, Settings } from '../types/app-types';
export function useList(resource: string, filters: Record<string, unknown> = {})
{
    const [page, setPage] = useState(1);
    const query = useQuery(
        {
            queryKey: [resource, filters, page],
            queryFn: () => api<RecordData[]>(`/${resource}${queryString({ ...filters, page, limit: 12 })}`),
        },
    );
    return { ...query, rows: query.data?.data ?? [], meta: query.data?.meta, page, setPage };
}
export function useAll(resource: string, filters: Record<string, unknown> = {}, enabled = true)
{
    return useQuery(
        { queryKey: [resource, 'all', filters], queryFn: () => allRecords(`/${resource}`, filters), enabled },
    );
}
export function useSettings()
{
    const { user } = useAuth();
    return useQuery(
        {
            queryKey: ['settings'],
            queryFn: async () => (await api<Settings>('/settings')).data,
            enabled: !!user,
            staleTime: 60000,
        },
    );
}
export function useAction()
{
    const [busy, setBusy] = useState(false);
    const client = useQueryClient();
    const toast = useToast();
    const run = async (action: () => Promise<unknown>, message: string | null = tr('تم الحفظ بنجاح')) =>
    {
        setBusy(true);
        try
        {
            await action();
            await client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
            if (message)
            {
                toast(message);
            }
            return true;
        }
        catch (error)
        {
            toast(error instanceof Error ? error.message : tr('تعذر إتمام العملية'), true);
            return false;
        }
        finally
        {
            setBusy(false);
        }
    };
    return { run, busy };
}
