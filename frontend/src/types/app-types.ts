export interface RecordData
{
    _id: string;
    [key: string]: any;
}
export interface ApiResponse<T>
{
    success: boolean;
    data: T;
    meta?: { page: number; limit: number; total: number; pages: number; };
}
export interface User
{
    id: string;
    name: string;
    email: string;
    role: string;
}
export interface Settings
{
    businessName: string;
    currency: string;
    timezone: string;
    lowCreditThreshold: number;
    expiryWarningDays: number;
    carryover: boolean;
    trialChargeable: boolean;
}
