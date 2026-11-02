import { describe, expect, it } from 'vitest';
import { sessionCookie } from '../src/utils/session-cookie.js';
const request = (hostname: string, preview = true) =>
    ({ hostname, get: () => preview ? '1' : undefined }) as any;
describe('session cookie isolation', () =>
{
    it('uses secure HTTP-only partitioned cookies for local embedded previews', () =>
    {
        const cookie = sessionCookie(request('localhost'), false);
        expect(cookie.name).toBe('tutor_preview_session');
        expect(cookie.options).toMatchObject(
            { secure: true, httpOnly: true, sameSite: 'none', partitioned: true, path: '/' },
        );
    });
    it('retains strict first-party authentication outside local preview mode', () =>
    {
        for (const req of [request('localhost', false), request('example.com'), request('192.168.1.10')])
        {
            const cookie = sessionCookie(req, false);
            expect(cookie.name).toBe('tutor_session');
            expect(cookie.options.sameSite).toBe('strict');
            expect(cookie.options.partitioned).toBeUndefined();
        }
    });
    it('cannot enable preview cookies in production', () =>
    {
        const cookie = sessionCookie(request('localhost'), true);
        expect(cookie.name).toBe('tutor_session');
        expect(cookie.options).toMatchObject({ secure: true, httpOnly: true, sameSite: 'strict' });
        expect(cookie.options.partitioned).toBeUndefined();
    });
});
