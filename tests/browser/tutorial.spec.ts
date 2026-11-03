import { expect, test } from './fixtures';
test.use({ reducedMotion: 'no-preference' });

for (const language of ['ar', 'en'] as const)
{
    test(`teacher tour explains postponement and makeups without changing records in ${language}`, async ({ page }) =>
    {
        test.setTimeout(120000);
        await page.goto('/login');
        const response = await page.request.post('/api/auth/register',
        {
            headers: { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' },
            data:
            {
                name: 'Tour Teacher',
                email: `tour-${language}@example.test`,
                password: 'tour-teacher-password-123',
            },
        });
        expect(response.status()).toBe(201);
        const user = (await response.json()).data;
        const mutations: string[] = [];
        const errors: string[] = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('request', request =>
        {
            if (new URL(request.url()).pathname.startsWith('/api/') && request.method() !== 'GET')
            {
                mutations.push(request.url());
            }
        });
        await page.goto('/');
        if (language === 'en')
        {
            await page.getByRole('button', { name: 'English', exact: true }).click();
        }
        const launch = page.getByRole('button',
        {
            name: language === 'ar' ? 'شرح البرنامج' : 'Start tutorial',
            exact: true,
        });
        for (const width of [320, 390, 768, 1440])
        {
            await page.setViewportSize({ width, height: 844 });
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
            await launch.click();
            const dialog = page.getByRole('dialog');
            await expect(dialog).toBeVisible();
            await expect(page.locator('.tour-shade mask rect')).toHaveCount(2);
            await expect(page.locator('.notebook-app')).toHaveAttribute('inert', '');
            await page.keyboard.press('Escape');
            await expect(dialog).toBeHidden();
            await expect(launch).toBeFocused();
            await expect(page.locator('.notebook-app')).not.toHaveAttribute('inert', '');
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await launch.click();
        const dialog = page.getByRole('dialog');
        let releasePage: () => void = () =>
        {};
        const delayedPage = new Promise<void>(resolve =>
        {
            releasePage = resolve;
        });
        await page.route('**/api/notebooks', async route =>
        {
            await delayedPage;
            await route.continue();
        });
        for (let step = 1; step <= 11; step++)
        {
            await expect(page.locator('.product-tour')).toHaveAttribute('data-step', String(step));
            if (step === 8)
            {
                await expect(dialog.locator('.tour-next')).toBeDisabled();
                await expect(page.locator('.notebook-topbar')).toBeAttached();
                releasePage();
            }
            await expect(dialog.getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(step));
            await expect(page.locator('.tour-shade mask rect')).toHaveCount(2);
            const bounds = (await dialog.boundingBox())!;
            expect(bounds.x).toBeGreaterThanOrEqual(0);
            expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
            expect(bounds.y).toBeGreaterThanOrEqual(0);
            expect(bounds.y + bounds.height).toBeLessThanOrEqual(844);
            if (step === 6 || step === 7)
            {
                await expect(dialog.locator('.tour-example')).toContainText(
                    step === 6 ? language === 'ar' ? '٢' : '2' : language === 'ar' ? '٣' : '3',
                );
                await page.screenshot(
                    { path: `test-results/tutorial-${language}-${step}.png`, fullPage: true },
                );
            }
            if (step === 7)
            {
                await dialog.getByRole('button',
                {
                    name: language === 'ar' ? 'السابق' : 'Previous',
                    exact: true,
                }).click();
                await expect(page.locator('.product-tour')).toHaveAttribute('data-step', '6');
                await dialog.getByRole('button',
                {
                    name: language === 'ar' ? 'التالي، فهمت' : 'Next, got it',
                    exact: true,
                }).click();
            }
            await dialog.getByRole('button',
            {
                name: step === 11
                    ? language === 'ar' ? 'فهمت، ابدأ الاستخدام' : 'Finish tutorial'
                    : language === 'ar'
                    ? 'التالي، فهمت'
                    : 'Next, got it',
                exact: true,
            }).click();
        }
        await expect(dialog).toBeHidden();
        await expect(page).toHaveURL('http://localhost:5187/');
        const id = user.id;
        expect(await page.evaluate(id => localStorage.getItem(`familo.tutorial.v1.${id}`), id)).toBe(
            'completed',
        );
        await launch.click();
        await expect(page.locator('.product-tour')).toHaveAttribute('data-step', '1');
        await dialog.getByRole('button', { name: language === 'ar' ? 'تخطي' : 'Skip', exact: true }).click();
        await page.reload();
        await expect(page.locator('.product-tour')).toHaveCount(0);
        expect(mutations).toEqual([]);
        expect(errors).toEqual([]);
    });
}
