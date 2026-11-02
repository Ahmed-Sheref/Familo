import type { RecordData } from '../../types/app-types';

export interface StudentAccount
{
    student: RecordData;
    enrollments: RecordData[];
    invoices: RecordData[];
    due: number;
    future: number;
    total: number;
}
