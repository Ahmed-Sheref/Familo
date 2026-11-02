export interface PlannerSlot
{
    subjects?: string[];
    kind: string;
    book: string;
    weekday: number;
    time: string;
    duration: number;
}
