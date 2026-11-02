export class AppError extends Error
{
    constructor(
        public status: number,
        message: string,
        public code = 'REQUEST_ERROR',
        public details?: unknown,
    )
    {
        super(message);
    }
}
export function assert(
    condition: unknown,
    message: string,
    status = 400,
    code?: string,
): asserts condition
{
    if (!condition)
    {
        throw new AppError(status, message, code);
    }
}
