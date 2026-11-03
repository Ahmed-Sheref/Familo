import type { RecordData } from '../../types/app-types';

export interface PlannerSlot
{
    subjects?: string[];
    kind: string;
    book: string;
    weekday: number;
    time: string;
    duration: number;
}

export interface PlannerEditor
{
    weekday: number;
    time: string;
    draftIndex?: number;
    lesson?: RecordData;
}
