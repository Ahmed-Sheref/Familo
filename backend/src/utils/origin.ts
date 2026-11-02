import { env } from '../config/env.js';

const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

export function isAllowedFrontendOrigin(
    origin: string | undefined,
    configuredOrigin = env.FRONTEND_ORIGIN,
    production = env.NODE_ENV === 'production',
): boolean
{
    if (!origin)
    {
        return false;
    }
    try
    {
        const actual = new URL(origin);
        const expected = new URL(configuredOrigin);
        // An Origin header contains only scheme, host and port, never a path or credentials.
        if (actual.origin !== origin)
        {
            return false;
        }
        if (actual.origin === expected.origin)
        {
            return true;
        }
        return (
            !production
            && loopbackHosts.has(expected.hostname)
            && loopbackHosts.has(actual.hostname)
            && actual.protocol === expected.protocol
            && actual.port === expected.port
        );
    }
    catch
    {
        return false;
    }
}
