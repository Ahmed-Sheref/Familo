import { expect, test } from './fixtures';

test('mobile date stays compact and a full-screen weekly editor books days without dragging a wide grid', async ({ page }) =>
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
    await page.getByRole('link', { name: 'افتح جدولك', exact: true }).click();
    await page.getByRole('button', { name: 'تعديل الجدول الأسبوعي', exact: true }).click();
    const mobile = page.locator('.mobile-week-planner');
    await expect(mobile).toBeVisible();
    await expect(page.locator('.planner-scroll')).toBeHidden();
    await mobile.getByRole('button', { name: /السبت/ }).click();
    await mobile.getByRole('button', { name: 'إضافة موعد', exact: true }).click();
    let dialog = page.getByRole('dialog');
    expect((await dialog.boundingBox())!.width).toBe(390);
    expect((await dialog.boundingBox())!.height).toBe(844);
    await dialog.getByLabel('الحصة لمين؟', { exact: true }).selectOption((await created.json()).data._id);
    await dialog.getByLabel('الساعة', { exact: true }).selectOption('9');
    await dialog.getByLabel('الدقيقة', { exact: true }).selectOption('30');
    await dialog.getByLabel('الفترة', { exact: true }).selectOption('am');
    await dialog.getByRole('checkbox', { name: 'الاثنين', exact: true }).check();
    await page.screenshot({ path: 'test-results/familo-mobile-weekly-fullscreen.png' });
    await dialog.getByRole('button', { name: 'إضافة المواعيد للمخطط', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(mobile.locator('.is-draft')).toHaveCount(1);
    await mobile.getByRole('button', { name: /الاثنين/ }).click();
    await expect(mobile.locator('.is-draft')).toHaveCount(1);
    await mobile.getByRole('button', { name: 'إزالة الموعد المقترح', exact: true }).click();
    await expect(mobile.locator('.is-draft')).toHaveCount(0);
    await mobile.getByRole('button', { name: 'إضافة موعد', exact: true }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('الحصة لمين؟', { exact: true }).selectOption(
        (await (await page.request.get('/api/notebooks')).json()).data.books[0]._id,
    );
    await dialog.getByLabel('الساعة', { exact: true }).selectOption('3');
    await dialog.getByLabel('الدقيقة', { exact: true }).selectOption('30');
    await dialog.getByLabel('الفترة', { exact: true }).selectOption('pm');
    await dialog.getByRole('checkbox', { name: 'الأربعاء', exact: true }).check();
    await dialog.getByRole('button', { name: 'إضافة المواعيد للمخطط', exact: true }).click();
    await expect(dialog).toBeHidden();
    await page.getByLabel('عدد أسابيع الجدول', { exact: true }).selectOption('2');
    const saved = page.waitForResponse(response =>
        response.url().endsWith('/api/weekly-planner') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'حفظ الجدول', exact: true }).click();
    expect((await saved).status()).toBe(201);
    expect((await (await saved).json()).data).toHaveLength(6);
    await page.getByRole('button', { name: 'تعديل الجدول الأسبوعي', exact: true }).click();
    await mobile.getByRole('button', { name: /السبت/ }).click();
    await expect(mobile.locator('.mobile-planner-entry')).toHaveCount(1);
    await mobile.locator('.mobile-planner-entry').click();
    await expect(page.getByRole('dialog', { name: 'تعديل الموعد', exact: true })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'إغلاق', exact: true }).click();
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.setViewportSize({ width: 320, height: 700 });
    await expect(page.getByRole('region', { name: 'Mobile weekly planner', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: 'test-results/familo-mobile-weekly-english.png', fullPage: true });
    expect(errors).toEqual([]);
});
