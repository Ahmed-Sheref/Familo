import { DateTime } from 'luxon';
import { expect, test } from './fixtures';

test('a fitted mobile month opens daily lessons and the week button opens the same inline workspace', async ({ page }) =>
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
                name: 'مدرس الشهر',
                email: 'month-calendar@example.test',
                password: 'month-calendar-password-123',
            },
        })).status(),
    ).toBe(201);
    const created = await page.request.post('/api/notebooks',
    {
        headers,
        data:
        {
            kind: 'group',
            name: 'مجموعة الشهر',
            students: [{ fullName: 'عمر' }],
            rules: { mode: 'lessons', quota: 4, price: 40000 },
            requestKey: crypto.randomUUID(),
        },
    });
    const book = (await created.json()).data;
    const today = DateTime.now().setZone('Asia/Riyadh');
    expect(
        (await page.request.post('/api/notebook-schedule',
        {
            headers,
            data:
            {
                kind: 'group',
                book: book._id,
                startsAt: today.set({ hour: 16, minute: 0, second: 0, millisecond: 0 }).toISO(),
                duration: 60,
                requestKey: crypto.randomUUID(),
            },
        })).status(),
    ).toBe(201);
    await page.goto('/schedule');
    await page.getByRole('button', { name: 'عرض الأسبوع', exact: true }).click();
    await expect(page.locator('.week-day')).toHaveCount(7);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'تعديل موعد مجموعة الشهر', exact: true }).click();
    await expect(page.getByRole('form', { name: 'تعديل الموعد داخل الأسبوع', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'إغلاق الإضافة', exact: true }).click();
    await page.getByRole('tab', { name: 'شهري', exact: true }).click();
    const month = page.locator('.view-month');
    expect(await month.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length))
        .toBe(7);
    expect(await month.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: 'test-results/familo-month-fitted-mobile.png', fullPage: true });
    await month.locator('.schedule-calendar-day').filter({ has: page.locator('.calendar-date-button small') })
        .getByRole('button').first().click();
    await expect(page.locator('.schedule-card')).toHaveCount(1);
    await page.getByRole('tab', { name: 'شهري', exact: true }).click();
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await month.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Next month', exact: true }).click();
    await expect(month.locator('.calendar-date-button small')).toHaveCount(0);
    await page.getByRole('button', { name: 'Previous month', exact: true }).click();
    await expect(month.locator('.calendar-date-button small')).toHaveCount(1);
    await page.screenshot({ path: 'test-results/familo-month-fitted-mobile-en.png', fullPage: true });
    expect(errors).toEqual([]);
});
