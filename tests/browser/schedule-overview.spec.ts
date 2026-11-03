import { DateTime } from 'luxon';
import { expect, test } from './fixtures';

test('mobile timetable opens a full-screen week and a fitted month with working day and lesson actions', async ({ page }) =>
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
                name: 'مدرس العرض الكامل',
                email: 'schedule-overview@example.test',
                password: 'schedule-overview-password-123',
            },
        })).status(),
    ).toBe(201);
    const created = await page.request.post('/api/notebooks',
    {
        headers,
        data:
        {
            kind: 'group',
            name: 'مجموعة العرض الكامل',
            students: [{ fullName: 'عمر' }],
            rules: { mode: 'lessons', quota: 4, price: 40000 },
            requestKey: crypto.randomUUID(),
        },
    });
    expect(created.status()).toBe(201);
    const book = (await created.json()).data;
    const today = DateTime.now().setZone('Asia/Riyadh');
    const start = today.minus({ days: (today.weekday + 1) % 7 });
    expect(
        (await page.request.post('/api/weekly-planner',
        {
            headers,
            data:
            {
                startsOn: start.toISODate(),
                weeks: 1,
                slots: [
                    ...Array.from(
                        { length: 7 },
                        (_, weekday) => (
                            { kind: 'group', book: book._id, weekday, time: '16:00', duration: 60 }
                        ),
                    ),
                    ...['18:00', '20:00'].map(time => (
                        { kind: 'group', book: book._id, weekday: 3, time, duration: 60 }
                    )),
                ],
                requestKey: crypto.randomUUID(),
            },
        })).status(),
    ).toBe(201);
    await page.goto('/schedule');
    const opener = page.getByRole('button', { name: 'عرض الجدول كاملًا', exact: true });
    await opener.click();
    let dialog = page.getByRole('dialog', { name: 'الجدول كاملًا', exact: true });
    await expect(dialog.locator('.calendar-lesson')).toHaveCount(7);
    expect((await dialog.boundingBox())!.width).toBe(390);
    expect((await dialog.boundingBox())!.height).toBe(844);
    expect(
        await dialog.locator('.schedule-calendar-scroll').evaluate(element =>
            element.scrollWidth <= element.clientWidth
        ),
    ).toBe(true);
    expect(
        (await dialog.locator('.view-week').boundingBox())!.y
            + (await dialog.locator('.view-week').boundingBox())!.height,
    ).toBeLessThanOrEqual(844);
    await page.screenshot({ path: 'test-results/familo-overview-week-mobile.png' });
    await dialog.locator('.calendar-more').click();
    await expect(page.locator('.schedule-card')).toHaveCount(3);
    await opener.click();
    dialog = page.getByRole('dialog', { name: 'الجدول كاملًا', exact: true });
    await dialog.getByRole('tab', { name: 'شهري', exact: true }).click();
    await expect(dialog.locator('.view-month')).toBeVisible();
    expect(
        await dialog.locator('.view-month').evaluate(element =>
            getComputedStyle(element).gridTemplateColumns.split(' ').length
        ),
    ).toBe(7);
    expect(
        await dialog.locator('.view-month').evaluate(element => element.scrollWidth <= element.clientWidth),
    ).toBe(true);
    await page.screenshot({ path: 'test-results/familo-overview-month-mobile.png' });
    await dialog.locator('.schedule-calendar-day:not(.outside-month)').filter(
        { has: page.locator('.calendar-date-button small') },
    ).first().getByRole('button').first().click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.schedule-card')).toHaveCount(1);
    await opener.click();
    dialog = page.getByRole('dialog', { name: 'الجدول كاملًا', exact: true });
    await dialog.locator('.calendar-lesson').first().click();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'تعديل الموعد', exact: true }))
        .toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'إغلاق', exact: true }).click();
    await page.getByRole('tab', { name: 'شهري', exact: true }).click();
    expect(await page.locator('.view-month').evaluate(element => element.scrollWidth <= element.clientWidth))
        .toBe(true);
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.getByRole('button', { name: 'Open full timetable', exact: true }).click();
    dialog = page.getByRole('dialog', { name: 'Full timetable', exact: true });
    await page.setViewportSize({ width: 320, height: 700 });
    await expect(dialog.getByRole('tab', { name: 'Monthly', exact: true })).toHaveAttribute(
        'aria-selected',
        'true',
    );
    expect(
        await dialog.locator('.view-month').evaluate(element => element.scrollWidth <= element.clientWidth),
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: 'test-results/familo-overview-month-mobile-en.png' });
    await dialog.getByRole('button', { name: 'Next month', exact: true }).click();
    await expect(dialog.locator('.calendar-lesson')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Previous month', exact: true }).click();
    await expect(dialog.locator('.calendar-date-button small').first()).toBeVisible();
    await dialog.getByRole('tab', { name: 'Weekly', exact: true }).click();
    await expect(dialog.locator('.calendar-lesson')).toHaveCount(7);
    expect(
        await dialog.locator('.calendar-date-button').evaluateAll(elements =>
            elements.every(element => element.scrollWidth <= element.clientWidth)
        ),
    ).toBe(true);
    expect(
        (await dialog.locator('.view-week').boundingBox())!.y
            + (await dialog.locator('.view-week').boundingBox())!.height,
    ).toBeLessThanOrEqual(700);
    expect(
        await dialog.locator('.schedule-calendar-scroll').evaluate(element =>
            element.scrollWidth <= element.clientWidth
        ),
    ).toBe(true);
    await page.screenshot({ path: 'test-results/familo-overview-week-mobile-en.png' });
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(errors).toEqual([]);
});
