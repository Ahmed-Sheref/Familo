import { expect, test } from './fixtures';

test('teacher self-registration, bilingual screens and draft recovery survive tab changes', async ({ page, context }) =>
{
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/login');
    await expect(page.locator('.auth-topbar .familo-brand')).toBeVisible();
    expect((await page.request.get('/familo-mark.svg')).status()).toBe(200);
    await page.screenshot({ path: 'test-results/familo-login-ar.png', fullPage: true });
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.screenshot({ path: 'test-results/familo-login-en.png', fullPage: true });
    await page.getByLabel('Email address', { exact: true }).fill('mona.usability@example.test');
    await page.getByLabel('Password', { exact: true }).fill('teacher-account-password-456');
    const otherTab = await context.newPage();
    await otherTab.goto('about:blank');
    await page.bringToFront();
    await expect(page.getByLabel('Email address', { exact: true })).toHaveValue(
        'mona.usability@example.test',
    );
    await expect(page.getByLabel('Password', { exact: true })).toHaveValue('teacher-account-password-456');
    await page.getByRole('tab', { name: 'Create an account', exact: true }).click();
    await expect(page.getByLabel('Email address', { exact: true })).toHaveValue(
        'mona.usability@example.test',
    );
    await page.getByLabel('Your full name', { exact: true }).fill('Mona Teacher');
    await page.getByLabel('Confirm password', { exact: true }).fill('incorrect-confirmation');
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await expect(page.getByText('The passwords do not match', { exact: true })).toBeVisible();
    await page.getByLabel('Confirm password', { exact: true }).fill('teacher-account-password-456');
    const registered = page.waitForResponse(response =>
        response.url().endsWith('/api/auth/register') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    expect((await registered).status()).toBe(201);
    await expect(page.getByRole('heading', { name: 'Where would you like to start?', exact: true }))
        .toBeVisible();
    await expect(page.locator('.notebook-navigation a')).toHaveCount(4);
    await expect(page.locator('#teacher-tools')).toBeHidden();
    expect((await (await page.request.get('/api/students')).json()).meta.total).toBe(0);
    for (
        const route of [
            '/students',
            '/groups',
            '/subscriptions',
            '/sessions',
            '/makeup-lessons',
            '/payments',
            '/collection',
            '/credit-transactions',
            '/reports',
            '/notifications',
            '/settings',
        ]
    )
    {
        await page.goto(route);
        await expect(page.locator('main h1')).toBeVisible();
        await expect(page.locator('main .loading')).toHaveCount(0);
        const copy = (await page.locator('body').innerText()).replaceAll('العربية', '');
        expect(copy.match(/[\u0600-\u06ff]/g), `English copy at ${route}`).toBeNull();
    }
    await page.goto('/notebooks');
    await expect(page.getByRole('heading', { name: 'Lesson register', exact: true })).toBeVisible();
    await page.screenshot({ path: 'test-results/familo-home-en-desktop.png', fullPage: true });
    await page.getByRole('button', { name: 'العربية', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { name: 'سجل الحصص', exact: true })).toBeVisible();
    await page.screenshot({ path: 'test-results/familo-home-ar-desktop.png', fullPage: true });
    await page.goto('/students?new=1');
    let dialog = page.getByRole('dialog');
    await dialog.getByLabel('اسم الطالب', { exact: true }).fill('Draft Student');
    await dialog.getByLabel('رقم الهاتف (اختياري)', { exact: true }).fill('01055555555');
    await otherTab.bringToFront();
    await page.bringToFront();
    await expect(dialog.getByLabel('اسم الطالب', { exact: true })).toHaveValue('Draft Student');
    await dialog.getByRole('button', { name: 'إغلاق', exact: true }).click();
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.getByRole('button', { name: 'Add student', exact: true }).click();
    dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Address', { exact: true })).toBeHidden();
    await dialog.getByRole('button', { name: 'Additional details', exact: true }).click();
    await expect(dialog.getByLabel('Address', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Additional details', exact: true }).click();
    await expect(dialog.getByLabel('Student name', { exact: true })).toHaveValue('Draft Student');
    await expect(dialog.getByLabel('Phone number (optional)', { exact: true })).toHaveValue('01055555555');
    await expect(dialog.getByText('Continue where you left off.', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain(
        'teacher-account-password-456',
    );
    await dialog.getByRole('button', { name: 'Save details', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('link', { name: /Draft Student/ })).toBeVisible();
    expect((await (await page.request.get('/api/students')).json()).meta.total).toBe(1);
    await page.getByRole('button', { name: 'Add student', exact: true }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('Student name', { exact: true }).fill('Unsaved Student');
    await page.reload();
    await expect(page.locator('main h1')).toHaveText('Students');
    await page.getByRole('button', { name: 'Add student', exact: true }).click();
    await expect(page.getByRole('dialog').getByLabel('Student name', { exact: true })).toHaveValue(
        'Unsaved Student',
    );
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Add student', exact: true }).click();
    await expect(page.getByRole('dialog').getByLabel('Student name', { exact: true })).toHaveValue('');
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.goto('/overview');
    await expect(page.getByRole('heading', { name: /Hello Mona/ })).toBeVisible();
    await page.getByRole('button', { name: 'Show more details and insights', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Revenue over the last 6 months', exact: true }))
        .toBeVisible();
    await expect(page.getByRole('heading', { name: 'Attendance overview', exact: true })).toBeVisible();
    const insightsCopy = await page.locator('#home-insights').innerText();
    expect(insightsCopy.match(/[\u0600-\u06ff]/g)).toBeNull();
    await page.getByRole('button', { name: 'Show more details and insights', exact: true }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: 'test-results/familo-home-en-mobile.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.locator('.account-toggle').click();
    await page.getByRole('link', { name: 'Students', exact: true }).click();
    await expect(page.locator('main h1')).toHaveText('Students');
    expect(errors).toEqual([]);
});
