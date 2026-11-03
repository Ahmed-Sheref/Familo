import { useQuery } from '@tanstack/react-query';
import { useAll } from '../../hooks/useData';
import { api } from '../../services/api';
import type { RecordData } from '../../types/app-types';
import { refId } from '../../utils/format';

export function useScheduleTargets()
{
    const books = useQuery(
        { queryKey: ['notebooks', ''], queryFn: async () => (await api<RecordData>('/notebooks')).data },
    );
    const students = useAll('students', { status: 'active' });
    const existing: RecordData[] = books.data?.books ?? [];
    const individuals = new Set(
        existing.filter(book => book.kind === 'individual').flatMap(book =>
            book.members.map((member: RecordData) => refId(member.student))
        ),
    );
    const targets: RecordData[] = [
        ...existing,
        ...(students.data ?? []).filter(student => !individuals.has(student._id)).map(student => (
            {
                _id: `student:${student._id}`,
                rawStudent: student._id,
                kind: 'individual',
                name: student.fullName,
                subject: '',
                subjects: [],
                members: [{ student }],
            }
        )),
    ];
    return (
        {
            targets,
            isPending: books.isPending || students.isPending,
            error: books.error || students.error,
            refetch: () => Promise.all([books.refetch(), students.refetch()]),
        }
    );
}
