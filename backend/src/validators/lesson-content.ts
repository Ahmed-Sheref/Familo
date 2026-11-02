import { z } from 'zod';

export const lessonSubjects = z.array(z.string().trim().min(1).max(100)).min(1).max(10)
    .refine(
        values => new Set(values.map(value => value.toLocaleLowerCase())).size === values.length,
        'المادة مكررة',
    );

export function subjectsFor(record: { subjects?: string[]; subject: string; }, selected?: string[])
{
    return selected ?? (record.subjects?.length ? record.subjects : [record.subject]);
}
