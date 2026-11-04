import { DateTime } from 'luxon';
import { expect, selectWeekday, test } from './fixtures';

test('home opens the schedule and weekly slots book multiple weekdays with correct noon and midnight times', async ({ page }) =>
{
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    const headers = { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' };
    await page.goto('/login');
    expect(
        (await page.request.post('/api/auth/register',
        {
            headers,
            data:
            {
                name: 'Weekly Teacher',
                email: 'weekly-planner@example.test',
                password: 'weekly-planner-password-123',
            },
        })).status(),
    ).toBe(201);
    const result = await page.request.post('/api/notebooks',
    {
        headers,
        data:
        {
            kind: 'group',
            name: 'مجموعة ثلاثة أيام',
            subject: 'رياضيات',
            students: [{ fullName: 'أحمد' }, { fullName: 'مريم' }],
            rules: { mode: 'lessons', quota: 4, price: 40000 },
            requestKey: crypto.randomUUID(),
        },
    });
    const bookId = (await result.json()).data._id;
    await page.goto('/');
    await expect(page.locator('.home-core-links > a')).toHaveCount(3);
    await page.locator('.notebook-navigation').getByRole('link', { name: 'جدول الحصص', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'جدول الحصص', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'تعديل الجدول الأسبوعي', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'مواعيد الأسبوع', exact: true })).toBeVisible();
    await selectWeekday(page, 0);
    await page.getByRole('button', { name: 'إضافة موعد يوم السبت', exact: true }).click();
    let dialog = page.getByRole('form', { name: 'إضافة مواعيد للأسبوع', exact: true });
    await dialog.getByLabel('الحصة لمين؟', { exact: true }).selectOption(bookId);
    await dialog.getByRole('checkbox', { name: 'الاثنين', exact: true }).check();
    await dialog.getByRole('checkbox', { name: 'الأربعاء', exact: true }).check();
    await expect(dialog.getByLabel('الساعة', { exact: true }).first().locator('option')).toHaveCount(12);
    await dialog.getByLabel('الساعة', { exact: true }).first().selectOption('12');
    await dialog.getByLabel('الدقيقة', { exact: true }).first().selectOption('30');
    await dialog.getByLabel('الفترة', { exact: true }).first().selectOption('pm');
    await dialog.getByLabel('عدد أسابيع الجدول', { exact: true }).selectOption('2');
    await dialog.getByRole('button', { name: /^تأكيد الحجز/ }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.week-entry.is-scheduled')).toHaveCount(3);
    await selectWeekday(page, 1);
    await page.getByRole('button', { name: 'إضافة موعد يوم الأحد', exact: true }).click();
    dialog = page.getByRole('form', { name: 'إضافة مواعيد للأسبوع', exact: true });
    await dialog.getByLabel('الحصة لمين؟', { exact: true }).selectOption(bookId);
    await dialog.getByLabel('الساعة', { exact: true }).selectOption('12');
    await dialog.getByLabel('الدقيقة', { exact: true }).selectOption('30');
    await dialog.getByLabel('الفترة', { exact: true }).selectOption('am');
    await page.getByLabel('عدد أسابيع الجدول', { exact: true }).selectOption('2');
    await page.screenshot({ path: 'test-results/familo-weekly-planner-desktop.png', fullPage: true });
    const saved = page.waitForResponse(r =>
        r.url().endsWith('/api/weekly-planner') && r.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /^تأكيد الحجز/ }).click();
    const response = await saved;
    expect(response.status()).toBe(201);
    const records = (await response.json()).data;
    expect(records).toHaveLength(2);
    expect(records.map((s: any) => DateTime.fromISO(s.startsAt).setZone('Asia/Riyadh').toFormat('HH:mm')))
        .toEqual(['00:30', '00:30']);
    const all = (await (await page.request.get('/api/sessions?limit=100')).json()).data;
    expect(all).toHaveLength(8);
    expect(
        all.filter((s: any) =>
            DateTime.fromISO(s.startsAt).setZone('Asia/Riyadh').toFormat('HH:mm') === '12:30'
        ),
    ).toHaveLength(6);
    const before = (await (await page.request.get(`/api/notebooks/group/${bookId}`)).json()).data;
    await expect(page.locator('.week-entry.is-draft')).toHaveCount(0);
    await page.getByRole('button', { name: 'العودة للجدول اليومي', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'جدول الحصص', exact: true })).toBeVisible();
    expect(before.members.every((m: any) => !m.cycle && m.outstanding === 0)).toBe(true);
    await page.getByRole('button', { name: 'تسجيل الحضور', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: /الكل حاضر/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'تأكيد الحضور وحساب الحصة', exact: true })
        .click();
    await expect(page.getByRole('dialog')).toBeHidden();
    const after = (await (await page.request.get(`/api/notebooks/group/${bookId}`)).json()).data;
    expect(after.members.map((m: any) => m.cycle.consumedCredits)).toEqual([1, 1]);
    await page.getByRole('button', { name: 'تعديل الجدول الأسبوعي', exact: true }).click();
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Week appointments', exact: true })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: 'test-results/familo-weekly-planner-mobile.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
});
