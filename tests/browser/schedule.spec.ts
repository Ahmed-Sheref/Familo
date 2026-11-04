import { DateTime } from 'luxon';
import { expect, selectWeekday, test } from './fixtures';

test('teacher schedules lessons with the calendar, confirms everyone or selects absent students, and sees SAR cycle totals', async ({ page }) =>
{
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('/login');
    const headers = { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' };
    expect(
        (await page.request.post('/api/auth/register',
        {
            headers,
            data:
            {
                name: 'Schedule Teacher',
                email: 'schedule-browser@example.test',
                password: 'schedule-browser-password-123',
            },
        })).status(),
    ).toBe(201);
    const setup = await page.request.post('/api/notebooks',
    {
        headers,
        data:
        {
            kind: 'group',
            name: 'جروب A',
            subject: 'الرياضيات',
            students: [{ fullName: 'أحمد' }, { fullName: 'مريم' }],
            rules: { mode: 'lessons', quota: 2, price: 40000 },
            requestKey: crypto.randomUUID(),
        },
    });
    expect(setup.status()).toBe(201);
    const book = (await setup.json()).data;
    expect((await (await page.request.get('/api/settings')).json()).data.currency).toBe('SAR');
    await page.goto('/schedule');
    const today = DateTime.now().setZone('Asia/Riyadh').toISODate()!;
    async function schedule(hour = '12')
    {
        await page.getByRole('button', { name: 'إضافة موعد', exact: true }).first().click();
        const dialog = page.getByRole('dialog');
        await dialog.getByLabel('الحصة لمين؟', { exact: true }).selectOption(`group:${book._id}`);
        await dialog.getByRole('button', { name: 'فتح التقويم', exact: true }).click();
        await dialog.getByRole('button', { name: today, exact: true }).click();
        await dialog.getByLabel('الساعة', { exact: true }).selectOption(hour);
        await dialog.getByLabel('الفترة', { exact: true }).selectOption('am');
        await dialog.getByLabel('الدقيقة', { exact: true }).selectOption('0');
        await page.screenshot({ path: 'test-results/familo-friendly-calendar.png', fullPage: true });
        await dialog.getByRole('button', { name: 'تم الاختيار', exact: true }).click();
        await dialog.getByRole('button', { name: 'حفظ الموعد', exact: true }).click();
        await expect(dialog).toBeHidden();
    }
    await schedule();
    await page.getByRole('button', { name: 'تسجيل الحضور', exact: true }).click();
    let dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /الكل حاضر/ }).click();
    await dialog.getByRole('button', { name: 'تأكيد الحضور وحساب الحصة', exact: true }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('button', { name: 'تمام، شكرًا', exact: true }).click();
    await schedule('1');
    await page.getByRole('button', { name: 'تسجيل الحضور', exact: true }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /فيه طلاب غايبين/ }).click();
    await dialog.getByRole('checkbox', { name: /مريم/ }).check();
    await page.screenshot({ path: 'test-results/familo-schedule-absence.png', fullPage: true });
    await dialog.getByRole('button', { name: 'تأكيد الحضور وحساب الحصة', exact: true }).click();
    await expect(dialog).toBeHidden();
    const data = (await (await page.request.get(`/api/notebooks/group/${book._id}`)).json()).data;
    expect(data.members[0].cycle.consumedCredits).toBe(2);
    expect(data.members[1].cycle.consumedCredits).toBe(1);
    expect(data.members[0].outstanding).toBe(40000);
    await expect(page.locator('.schedule-card.is-completed')).toHaveCount(2);
    await page.screenshot({ path: 'test-results/familo-schedule-desktop.png', fullPage: true });
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: 'test-results/familo-schedule-mobile-en.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('.account-toggle').click();
    await page.getByRole('link', { name: 'Revenue', exact: true }).click();
    await page.locator('.account-student').first().click();
    await expect(page.locator('.account-due-amount')).toContainText('SAR');
    expect(errors).toEqual([]);
});

test('teacher edits single and recurring lessons from day, week and month views on desktop and mobile', async ({ page }) =>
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
                name: 'Calendar Teacher',
                email: 'calendar-edit@example.test',
                password: 'calendar-edit-password-123',
            },
        })).status(),
    ).toBe(201);
    const createdBook = await page.request.post('/api/notebooks',
    {
        headers,
        data:
        {
            kind: 'group',
            name: 'مجموعة التقويم',
            subject: 'الرياضيات',
            students: [{ fullName: 'أحمد' }, { fullName: 'مريم' }],
            rules: { mode: 'lessons', quota: 4, price: 40000 },
            requestKey: crypto.randomUUID(),
        },
    });
    const book = (await createdBook.json()).data;
    const anchor = DateTime.now().setZone('Asia/Riyadh').startOf('day').plus({ days: 1 }).set({ hour: 10 });
    const seriesResponse = await page.request.post('/api/notebook-schedule',
    {
        headers,
        data:
        {
            kind: 'group',
            book: book._id,
            startsAt: anchor.toUTC().toISO(),
            duration: 60,
            repeatWeeks: 3,
            requestKey: crypto.randomUUID(),
        },
    });
    expect(seriesResponse.status()).toBe(201);
    const series = (await seriesResponse.json()).data;
    await page.goto('/schedule');
    await page.getByLabel('اختار يوم', { exact: true }).fill(anchor.toISODate()!);
    await expect(page.locator('.schedule-card')).toHaveCount(1);
    await page.getByRole('button', { name: 'تعديل الموعد', exact: true }).click();
    let dialog = page.getByRole('dialog');
    const moved = anchor.plus({ days: 1 }).set({ hour: 11 });
    await dialog.getByLabel('موعد الحصة', { exact: true }).fill(moved.toFormat("yyyy-MM-dd'T'HH:mm"));
    await dialog.getByLabel('مدة الحصة', { exact: true }).selectOption('90');
    await dialog.getByRole('button', { name: 'حفظ التعديل', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.schedule-time strong')).toContainText('١١');
    expect((await (await page.request.get(`/api/sessions/${series[1]._id}`)).json()).data.startsAt).toBe(
        series[1].startsAt,
    );
    await page.getByRole('tab', { name: 'أسبوعي', exact: true }).click();
    await expect(page.locator('.week-agenda .week-day')).toHaveCount(7);
    await page.screenshot({ path: 'test-results/familo-schedule-week.png', fullPage: true });
    await selectWeekday(page, (moved.weekday + 1) % 7);
    await page.locator('.week-saved-main').first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'تعديل الموعد', exact: true }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('تطبيق التعديل على', { exact: true }).selectOption('following');
    const repeated = moved.plus({ days: 1 }).set({ hour: 12 });
    await dialog.getByLabel('موعد الحصة', { exact: true }).fill(repeated.toFormat("yyyy-MM-dd'T'HH:mm"));
    await dialog.getByRole('button', { name: 'حفظ التعديل', exact: true }).click();
    await expect(dialog).toBeHidden();
    const second = (await (await page.request.get(`/api/sessions/${series[1]._id}`)).json()).data;
    expect(second.startsAt).toBe(repeated.plus({ weeks: 1 }).toUTC().toISO());
    await page.getByRole('tab', { name: 'شهري', exact: true }).click();
    await expect(page.locator('.view-month .schedule-calendar-day').first()).toBeVisible();
    await expect(page.locator('.calendar-lesson')).toHaveCount(3);
    await page.screenshot({ path: 'test-results/familo-schedule-month.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await expect(page.getByRole('tab', { name: 'Monthly', exact: true })).toHaveAttribute(
        'aria-selected',
        'true',
    );
    await page.screenshot({ path: 'test-results/familo-schedule-month-mobile.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('tab', { name: 'Weekly', exact: true }).click();
    await expect(page.locator('.week-agenda .week-day')).toHaveCount(7);
    await selectWeekday(page, (repeated.weekday + 1) % 7);
    await page.locator('.week-saved-main').first().click();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Reschedule', exact: true }))
        .toBeVisible();
    expect(errors).toEqual([]);
});
