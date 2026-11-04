import { expect, selectWeekday, test } from './fixtures';

test('mobile date stays compact and the inline weekly editor books days without hiding the week', async ({ page }) =>
{
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login');
    const headers = { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' };
    expect(
        (await page.request.post('/api/auth/register',
        {
            headers,
            data:
            {
                name: 'مدرس الموبايل',
                email: 'mobile-planner@example.test',
                password: 'mobile-planner-password-123',
            },
        })).status(),
    ).toBe(201);
    const created = await page.request.post('/api/notebooks',
    {
        headers,
        data:
        {
            kind: 'group',
            name: 'مجموعة الموبايل',
            subject: 'رياضيات',
            students: [{ fullName: 'عمر' }],
            rules: { mode: 'lessons', quota: 4, price: 40000 },
            requestKey: crypto.randomUUID(),
        },
    });
    expect(created.status()).toBe(201);
    await page.goto('/');
    await expect(page.locator('.today-date time')).toBeVisible();
    await expect(page.locator('.today-hijri')).toBeVisible();
    expect((await page.locator('.today-date').boundingBox())!.height).toBeLessThan(65);
    await page.screenshot({ path: 'test-results/familo-home-compact-mobile.png', fullPage: true });
    await page.locator('.notebook-navigation').getByRole('link', { name: 'جدول الحصص', exact: true }).click();
    await page.getByRole('button', { name: 'تعديل الجدول الأسبوعي', exact: true }).click();
    const mobile = page.locator('.week-agenda');
    await expect(mobile).toBeVisible();
    expect((await page.locator('.week-toolbar').boundingBox())!.height).toBeLessThan(70);
    await expect(page.locator('.week-day:visible')).toHaveCount(1);
    await page.locator('.week-jump > summary').click();
    await page.getByRole('button', { name: 'فتح التقويم', exact: true }).click();
    const calendar = page.locator('.week-jump .friendly-calendar');
    await expect(calendar).toBeVisible();
    const calendarBox = (await calendar.boundingBox())!;
    expect(calendarBox.x).toBeGreaterThanOrEqual(0);
    expect(calendarBox.x + calendarBox.width).toBeLessThanOrEqual(390);
    expect((await calendar.locator('.friendly-calendar-grid button').first().boundingBox())!.width)
        .toBeGreaterThanOrEqual(28);
    await page.locator('.week-jump > summary').click();
    await expect(page.locator('.planner-grid')).toHaveCount(0);
    await selectWeekday(page, 0);
    await mobile.getByRole('button', { name: 'إضافة موعد يوم السبت', exact: true }).click();
    let dialog = page.getByRole('form', { name: 'إضافة مواعيد للأسبوع', exact: true });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await dialog.getByLabel('الحصة لمين؟', { exact: true }).selectOption((await created.json()).data._id);
    await dialog.getByLabel('الساعة', { exact: true }).selectOption('9');
    await dialog.getByLabel('الدقيقة', { exact: true }).selectOption('30');
    await dialog.getByLabel('الفترة', { exact: true }).selectOption('am');
    await dialog.getByRole('checkbox', { name: 'الاثنين', exact: true }).check();
    await page.screenshot({ path: 'test-results/familo-mobile-weekly-fullscreen.png' });
    await dialog.getByRole('button', { name: /^تأكيد الحجز/ }).click();
    await expect(dialog).toBeHidden();
    await expect(mobile.locator('.is-scheduled')).toHaveCount(2);
    await selectWeekday(page, 2);
    await mobile.getByRole('button', { name: 'إضافة موعد يوم الاثنين', exact: true }).click();
    dialog = page.getByRole('form', { name: 'إضافة مواعيد للأسبوع', exact: true });
    await dialog.getByLabel('الحصة لمين؟', { exact: true }).selectOption(
        (await (await page.request.get('/api/notebooks')).json()).data.books[0]._id,
    );
    await dialog.getByLabel('الساعة', { exact: true }).selectOption('3');
    await dialog.getByLabel('الدقيقة', { exact: true }).selectOption('30');
    await dialog.getByLabel('الفترة', { exact: true }).selectOption('pm');
    await dialog.getByRole('checkbox', { name: 'الأربعاء', exact: true }).check();
    await page.getByLabel('عدد أسابيع الجدول', { exact: true }).selectOption('2');
    const saved = page.waitForResponse(response =>
        response.url().endsWith('/api/weekly-planner') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /^تأكيد الحجز/ }).click();
    expect((await saved).status()).toBe(201);
    expect((await (await saved).json()).data).toHaveLength(4);
    await expect(page.getByTestId('week-day-0').locator('.week-entry')).toHaveCount(1);
    await selectWeekday(page, 0);
    await page.getByTestId('week-day-0').locator('.week-saved-main').click();
    await expect(page.getByRole('form', { name: 'تعديل الموعد داخل الأسبوع', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'إغلاق الإضافة', exact: true }).click();
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.setViewportSize({ width: 320, height: 700 });
    await expect(page.getByRole('region', { name: 'Week appointments', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: 'test-results/familo-mobile-weekly-english.png', fullPage: true });
    expect(errors).toEqual([]);
});
