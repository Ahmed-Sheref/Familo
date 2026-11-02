import { useQuery } from '@tanstack/react-query';
import { api } from '../../services/api';
import type { RecordData } from '../../types/app-types';

export function useLearningRecords(path = '')
{
    return useQuery(
        {
            queryKey: ['notebooks', path],
            queryFn: async () => (await api<RecordData>(`/notebooks${path}`)).data,
        },
    );
}
