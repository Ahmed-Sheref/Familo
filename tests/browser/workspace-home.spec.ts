import { DateTime } from 'luxon';
import { expect, test } from './fixtures';

test('teacher home, optional student contacts and future attendance show copyable individual progress for groups and students', async ({ page, context }) =>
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
                name: 'مدرس التجربة',
                email: 'home-progress@example.test',
                password: 'home-progress-password-123',
            },
        })).status(),
    ).toBe(201);
    await page.goto('/');
    await expect(page.locator('.home-date')).toHaveCount(1);
    await expect(page.locator('.today-date time')).toBeVisible();
    await expect(page.locator('.today-hijri')).toBeVisible();
    await expect(page.locator('.notebook-app > .today-date')).toHaveCount(0);
    const dates = await page.locator('.today-date').boundingBox();
    expect(dates).not.toBeNull();
    await expect(page.locator('.home-next')).toBeVisible();
    await expect(page.locator('.home-start-choices > button')).toHaveCount(2);
    await expect(page.locator('.notebook-navigation a')).toHaveCount(4);
    await page.screenshot({ path: 'test-results/familo-home-desktop.png', fullPage: true });
    await page.locator('.notebook-navigation').getByRole('link', { name: 'الطلاب', exact: true }).click();
    await page.getByRole('button', { name: 'إضافة طالب', exact: true }).click();
    let dialog = page.getByRole('dialog');
    await dialog.getByLabel('اسم الطالب', { exact: true }).fill('عمر');
    await expect(dialog.getByLabel('رقم الهاتف (اختياري)', { exact: true })).toHaveValue('');
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await dialog.getByRole('button', { name: 'حفظ البيانات', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('link', { name: /عمر/ })).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    const student = (await (await page.request.get('/api/students')).json()).data[0];
    expect(student.phone).toBe('');
    await page.goto('/notebooks');
    await page.getByRole('button', { name: 'إضافة مجموعة أو طالب', exact: true }).first().click();
    dialog = page.getByRole('dialog');
    await expect(dialog.locator('.existing-students')).toHaveAttribute('open', '');
    await dialog.getByRole('checkbox', { name: 'عمر', exact: true }).check();
    await dialog.getByLabel('اسم المجموعة', { exact: true }).fill('مجموعة التجربة');
    await dialog.getByLabel('المادة', { exact: true }).fill('رياضيات');
    await dialog.getByLabel('أسماء طلاب جدد، كل اسم في سطر', { exact: true }).fill('ليلى');
    await dialog.getByLabel('الدفع بعد كام حصة؟', { exact: true }).fill('2');
    await dialog.getByLabel('مبلغ الدورة بالريال', { exact: true }).fill('100');
    await dialog.getByRole('button', { name: 'عرض الحصص', exact: true }).click();
    await expect(dialog).toBeHidden();
    const group = (await (await page.request.get('/api/notebooks')).json()).data.books[0];
    const tomorrow = DateTime.now().setZone('Asia/Riyadh').plus({ days: 1 }).set(
        { hour: 14, minute: 0, second: 0, millisecond: 0 },
    );
    await page.getByRole('button', { name: 'تسجيل حصة', exact: true }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('تاريخ الحصة ووقتها', { exact: true }).fill(
        tomorrow.toFormat("yyyy-MM-dd'T'HH:mm"),
    );
    await dialog.getByRole('button', { name: 'حفظ الحصة', exact: true }).click();
    await expect(dialog).toBeHidden();
    const feedback = page.getByRole('region', { name: 'ملخص الحصة المسجلة', exact: true });
    await expect(feedback.locator('.feedback-student')).toHaveCount(2);
    const omar = feedback.locator('.feedback-student').filter(
        { has: page.getByText('عمر', { exact: true }) },
    );
    await expect(omar.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    await expect(omar.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '2');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await omar.getByRole('button', { name: 'نسخ رسالة الطالب', exact: true }).click();
    await expect(omar.getByRole('button', { name: 'تم النسخ', exact: true })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain('عمر');
    expect(copied).not.toMatch(/ليلى|ريال|مستحق|سداد/);
    await feedback.getByRole('button', { name: 'تمام، شكرًا', exact: true }).click();
    const scheduledAt = tomorrow.plus({ days: 1 }).set({ hour: 16 });
    expect(
        (await page.request.post('/api/notebook-schedule',
        {
            headers,
            data:
            {
                kind: 'group',
                book: group._id,
                startsAt: scheduledAt.toUTC().toISO(),
                duration: 60,
                requestKey: crypto.randomUUID(),
            },
        })).status(),
    ).toBe(201);
    await page.getByRole('link', { name: 'الرئيسية', exact: true }).click();
    await page.locator('.notebook-navigation').getByRole('link', { name: 'جدول الحصص', exact: true }).click();
    await page.getByLabel('اختار يوم', { exact: true }).fill(scheduledAt.toISODate()!);
    await expect(page.getByRole('button', { name: 'تسجيل الحضور', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'تسجيل الحضور', exact: true }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /فيه طلاب غايبين/ }).click();
    await dialog.getByRole('checkbox', { name: /ليلى/ }).check();
    await dialog.getByRole('button', { name: 'تأكيد الحضور وحساب الحصة', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(omar.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
    const layla = feedback.locator('.feedback-student').filter(
        { has: page.getByText('ليلى', { exact: true }) },
    );
    await expect(layla.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    expect(
        await layla.getByRole('progressbar').evaluate(element =>
            element.firstElementChild!.getBoundingClientRect().width / element.getBoundingClientRect().width
        ),
    ).toBeCloseTo(0.5, 1);
    await expect(layla).toContainText('غائب');
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: 'test-results/familo-group-progress-mobile.png', fullPage: true });
    await feedback.getByRole('button', { name: 'تمام، شكرًا', exact: true }).click();
    await page.goto('/collection');
    await page.locator('.account-student').filter({ hasText: 'عمر' }).click();
    await expect(page.locator('.account-due-amount')).toContainText('١٠٠');
    const individualResult = await page.request.post('/api/notebooks',
    {
        headers,
        data:
        {
            kind: 'individual',
            name: 'آدم',
            subject: 'الإنجليزي',
            students: [{ fullName: 'آدم' }],
            rules: { mode: 'lessons', quota: 3, price: 15000 },
            requestKey: crypto.randomUUID(),
        },
    });
    expect(individualResult.status()).toBe(201);
    const individual = (await individualResult.json()).data;
    const individualTime = tomorrow.plus({ days: 2 }).set({ hour: 18 });
    expect(
        (await page.request.post('/api/notebook-schedule',
        {
            headers,
            data:
            {
                kind: 'individual',
                book: individual._id,
                startsAt: individualTime.toUTC().toISO(),
                duration: 60,
                requestKey: crypto.randomUUID(),
            },
        })).status(),
    ).toBe(201);
    await page.goto('/schedule');
    await page.getByLabel('اختار يوم', { exact: true }).fill(individualTime.toISODate()!);
    await page.getByRole('button', { name: 'تسجيل الحضور', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'تأكيد الحضور وحساب الحصة', exact: true })
        .click();
    await expect(feedback.locator('.feedback-student')).toHaveCount(1);
    await expect(feedback.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    await expect(feedback.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '3');
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Recorded lesson summary', exact: true })).toContainText(
        'Completed 1 of 3 lessons',
    );
    await page.screenshot({ path: 'test-results/familo-individual-progress-mobile-en.png', fullPage: true });
    await page.getByRole('link', { name: 'Home', exact: true }).click();
    await expect(page.locator('.attendance-feedback')).toHaveCount(0);
    await expect(page.locator('.home-core-links > a')).toHaveCount(3);
    await page.screenshot({ path: 'test-results/familo-home-mobile-en.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('.account-toggle').click();
    await page.locator('.teacher-more-tools summary').click();
    await page.getByRole('link', { name: 'Subscriptions', exact: true }).click();
    await expect(page.locator('main')).not.toContainText('2099');
    await expect(page.getByRole('button', { name: 'Renew', exact: true })).toHaveCount(0);
    await expect(page.locator('main')).toContainText('Collection after lesson completion');
    expect(errors).toEqual([]);
});
