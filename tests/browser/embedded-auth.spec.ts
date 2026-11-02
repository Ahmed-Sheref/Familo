import { createServer } from 'node:http';
import { expect, test } from './fixtures';

test('embedded preview keeps login, reload and logout working with isolated HTTP-only cookies', async ({ page, context }) =>
{
    const host = createServer((_req, res) =>
    {
        res.setHeader('Content-Type', 'text/html');
        res.end(
            '<iframe title="Mobile preview" width="390" height="844" src="http://localhost:5187/login"></iframe>',
        );
    });
    await new Promise<void>(resolve => host.listen(0, '127.0.0.1', resolve));
    try
    {
        const address = host.address() as { port: number; };
        await page.goto(`http://127.0.0.1:${address.port}/`);
        const frame = page.frameLocator('iframe');
        await expect(frame.getByLabel('البريد الإلكتروني', { exact: true })).toBeVisible();
        // Reproduce the original policy: a successful login cannot authenticate the next request.
        const embedded = page.frames().find(item => item.url().startsWith('http://localhost:5187/'))!;
        const baseline = await embedded.evaluate(async () =>
        {
            const login = await fetch('/api/auth/login',
            {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Daftar' },
                body: JSON.stringify(
                    { email: 'browser@example.test', password: 'browser-tests-only-password' },
                ),
            });
            const me = await fetch('/api/auth/me', { credentials: 'include' });
            return { login: login.status, me: me.status };
        });
        expect(baseline).toEqual({ login: 200, me: 401 });
        await frame.getByLabel('البريد الإلكتروني', { exact: true }).fill('browser@example.test');
        await frame.getByLabel('كلمة المرور', { exact: true }).fill('browser-tests-only-password');
        await frame.getByRole('button', { name: 'الدخول إلى مساحتي', exact: true }).click();
        await expect(frame.getByRole('heading', { name: 'تحب تبدأ بإيه؟', exact: true })).toBeVisible();
        await page.reload();
        await expect(frame.getByRole('heading', { name: 'تحب تبدأ بإيه؟', exact: true })).toBeVisible();
        const cookies = await context.cookies();
        expect(cookies.some(c => c.httpOnly && c.sameSite === 'None' && c.secure && c.partitionKey)).toBe(
            true,
        );
        await frame.locator('.account-toggle').click();
        await frame.getByRole('button', { name: 'تسجيل الخروج', exact: true }).click();
        await page.reload();
        await expect(frame.getByRole('button', { name: 'الدخول إلى مساحتي', exact: true })).toBeVisible();
    }
    finally
    {
        await new Promise<void>(resolve => host.close(() => resolve()));
    }
});

test('a rejected session leaves the login fields intact and displays an actionable error', async ({ page }) =>
{
    await page.route(
        '**/api/auth/login',
        route =>
            route.fulfill(
                {
                    status: 200,
                    contentType: 'application/json',
                    body: JSON.stringify(
                        {
                            success: true,
                            data:
                            {
                                id: '000000000000000000000001',
                                name: 'Teacher',
                                email: 'browser@example.test',
                                role: 'teacher',
                            },
                        },
                    ),
                },
            ),
    );
    await page.goto('/login');
    await page.getByLabel('البريد الإلكتروني', { exact: true }).fill('browser@example.test');
    await page.getByLabel('كلمة المرور', { exact: true }).fill('browser-tests-only-password');
    await page.getByRole('button', { name: 'الدخول إلى مساحتي', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('المتصفح لم يحفظ جلسة الدخول');
    await expect(page.getByLabel('البريد الإلكتروني', { exact: true })).toHaveValue('browser@example.test');
    await expect(page.getByLabel('كلمة المرور', { exact: true })).toHaveValue('browser-tests-only-password');
    await expect(page).toHaveURL(/login/);
});
