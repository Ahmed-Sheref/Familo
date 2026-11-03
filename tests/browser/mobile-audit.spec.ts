import { expect, test } from './fixtures';

for (const language of ['ar', 'en'] as const)
{
    test(`mobile layout audit covers all teacher pages and dialogs in ${language}`, async ({ page }) =>
    {
        test.setTimeout(180000);
        const errors: string[] = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('/login');
        const headers = { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' };
        expect(
            (await page.request.post('/api/auth/register',
            {
                headers,
                data:
                {
                    name: 'مدرس المراجعة',
                    email: `mobile-audit-${language}@example.test`,
                    password: 'mobile-audit-password-123',
                },
            })).status(),
        ).toBe(201);
        const result = await page.request.post('/api/notebooks',
        {
            headers,
            data:
            {
                kind: 'group',
                name: 'مجموعة الرياضيات والعلوم للمرحلة الابتدائية',
                subject: 'رياضيات',
                subjects: ['رياضيات', 'علوم', 'English'],
                students: [{ fullName: 'طالب باسم طويل لاختبار العرض على الموبايل' },
                {
                    fullName: 'Second student with a longer display name',
                }],
                rules: { mode: 'lessons', quota: 4, price: 15000 },
                requestKey: crypto.randomUUID(),
            },
        });
        expect(result.status()).toBe(201);
        const book = (await result.json()).data;
        const student = (await (await page.request.get('/api/students')).json()).data[0];
        await page.goto('/');
        if (language === 'en')
        {
            await page.getByRole('button', { name: 'English', exact: true }).click();
        }
        const routes = [
            '/',
            '/schedule',
            '/students',
            '/groups',
            '/notebooks',
            '/collection',
            '/payments',
            '/subscriptions',
            '/reports',
            '/settings',
            '/sessions',
            '/makeup-lessons',
            '/credit-transactions',
            '/notifications',
            `/groups/${book._id}`,
            `/students/${student._id}`,
            `/notebooks/group/${book._id}`,
        ];
        for (const width of [320, 390, 768])
        {
            await page.setViewportSize({ width, height: 844 });
            for (const route of routes)
            {
                await page.goto(route);
                await expect(page.locator('main h1').first()).toBeVisible();
                await expect(page.locator('main .loading')).toHaveCount(0);
                const dimensions = await page.evaluate(() => (
                    { width: innerWidth, scroll: document.documentElement.scrollWidth }
                ));
                expect(dimensions.scroll, `${language} ${width}px ${route}`).toBeLessThanOrEqual(
                    dimensions.width,
                );
                if (width < 701)
                {
                    const alignment = await page.locator('.notebook-navigation a').evaluateAll(links =>
                        links.map(link =>
                        {
                            const icon = link.querySelector('svg')!.getBoundingClientRect();
                            const label = link.querySelector('.nav-label')!.getBoundingClientRect();
                            return (
                                {
                                    center: Math.abs(icon.x + icon.width / 2 - label.x - label.width / 2),
                                    below: label.top >= icon.bottom,
                                }
                            );
                        })
                    );
                    expect(alignment.every(item => item.center < 1 && item.below), `${route} icon labels`)
                        .toBe(true);
                }
                if (
                    width === 390
                    && ['/groups', '/students', '/collection', '/reports', '/settings'].includes(route)
                )
                {
                    await page.screenshot(
                        {
                            path: `test-results/mobile-audit-${language}-${route.slice(1)}.png`,
                            fullPage: true,
                        },
                    );
                }
            }
            await page.goto('/groups');
            await page.getByRole('button',
            {
                name: language === 'ar' ? 'مجموعة جديدة' : 'New group',
                exact: true,
            }).click();
            const dialog = page.getByRole('dialog');
            await expect(dialog).toBeVisible();
            expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(width);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
            if (width === 390)
            {
                await page.screenshot({ path: `test-results/mobile-audit-${language}-group-form.png` });
            }
            await dialog.getByRole('button', { name: language === 'ar' ? 'إغلاق' : 'Close', exact: true })
                .click();
        }
        expect(errors).toEqual([]);
    });
}
