import type { CookieOptions, Request } from 'express';
import { env } from '../config/env.js';

export function sessionCookie(
    req: Pick<Request, 'hostname' | 'get'>,
    production = env.NODE_ENV === 'production',
): { name: string; options: CookieOptions; }
{
    const embedded = !production && ['localhost', '127.0.0.1', '[::1]', '::1'].includes(req.hostname)
        && req.get('X-Familo-Preview') === '1';
    return (
        {
            name: embedded ? 'tutor_preview_session' : 'tutor_session',
            options:
            {
                httpOnly: true,
                path: '/',
                secure: production || embedded,
                sameSite: embedded ? 'none' : 'strict',
                ...(embedded ? { partitioned: true } : {}),
            },
        }
    );
}
