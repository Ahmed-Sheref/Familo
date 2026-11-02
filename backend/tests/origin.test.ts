import { describe, expect, it } from 'vitest';
import { isAllowedFrontendOrigin } from '../src/utils/origin.js';

describe('frontend origin policy', () =>
{
    const configured = 'http://localhost:5173';
    it.each(['http://localhost:5173', 'http://127.0.0.1:5173', 'http://[::1]:5173'])(
        'accepts the same local development endpoint: %s',
        (origin) =>
        {
            expect(isAllowedFrontendOrigin(origin, configured, false)).toBe(true);
        },
    );
    it.each([
        undefined,
        'null',
        'invalid',
        'http://localhost:5174',
        'https://localhost:5173',
        'http://localhost.attacker.test:5173',
        'http://127.1:5173',
        'http://0.0.0.0:5173',
        'http://localhost:5173/path',
        'http://user:password@localhost:5173',
    ])('rejects a missing, unrelated or malformed development origin: %s', (origin) =>
    {
        expect(isAllowedFrontendOrigin(origin, configured, false)).toBe(false);
    });
    it('does not infer local access for a configured remote frontend', () =>
    {
        expect(
            isAllowedFrontendOrigin('http://localhost:5173', 'https://teacher.example.test', false),
        ).toBe(false);
    });
    it('requires the exact configured origin in production', () =>
    {
        expect(isAllowedFrontendOrigin(configured, configured, true)).toBe(true);
        expect(isAllowedFrontendOrigin('http://127.0.0.1:5173', configured, true)).toBe(false);
        expect(
            isAllowedFrontendOrigin('https://teacher.example.test', 'https://teacher.example.test', true),
        ).toBe(true);
        expect(
            isAllowedFrontendOrigin('https://other.example.test', 'https://teacher.example.test', true),
        ).toBe(false);
    });
});
