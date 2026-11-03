import { DateTime } from 'luxon';
import { expect, test } from './fixtures';

test('teacher notebook: create, mark, postpone, make up, collect a partial payment and use both languages on mobile', async ({ page, context }) =>
{
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('/login');
    const result = await page.request.post('/api/auth/register',
    {
        headers: { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' },
        data:
        {
            name: 'Notebook Teacher',
            email: 'notebook-browser@example.test',
            password: 'notebook-browser-password-123',
        },
    });
    expect(result.status()).toBe(201);
    await page.goto('/notebooks');
    await expect(page.locator('main h1')).toHaveText('سجل الحصص');
    await page.getByRole('button', { name: 'إضافة مجموعة أو طالب', exact: true }).first().click();
    let dialog = page.getByRole('dialog');
    await dialog.getByLabel('اسم المجموعة', { exact: true }).fill('مجموعة الرياضيات');
    await dialog.getByLabel('المادة', { exact: true }).fill('رياضيات');
    await dialog.getByLabel('أسماء طلاب جدد، كل اسم في سطر', { exact: true }).fill(
        'أحمد محمد\nمريم علي\nعمر حسن',
    );
    await dialog.getByLabel('الدفع بعد كام حصة؟', { exact: true }).fill('2');
    await dialog.getByLabel('مبلغ الدورة بالريال', { exact: true }).fill('400');
    const otherTab = await context.newPage();
    await otherTab.goto('about:blank');
    await page.bringToFront();
    await expect(dialog.getByLabel('اسم المجموعة', { exact: true })).toHaveValue('مجموعة الرياضيات');
    await dialog.getByRole('button', { name: 'عرض الحصص', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('main h1')).toHaveText('مجموعة الرياضيات');
    const now = DateTime.now().setZone('Asia/Riyadh');
    async function saveLesson(dayOffset: number, kind = 'حصة عادية', absent = false)
    {
        await page.getByRole('button', { name: 'تسجيل حصة', exact: true }).click();
        dialog = page.getByRole('dialog');
        await dialog.getByRole('button', { name: kind, exact: true }).click();
        await dialog.getByLabel('تاريخ الحصة ووقتها', { exact: true }).fill(
            now.minus({ days: dayOffset, minutes: 1 }).toFormat("yyyy-MM-dd'T'HH:mm"),
        );
        if (absent)
        {
            await dialog.getByRole('group', { name: 'عمر حسن', exact: true }).getByRole('button',
            {
                name: 'غائب',
                exact: true,
            }).click();
        }
        if (kind === 'تعويضية')
        {
            await dialog.getByLabel('تعويض عن أي حصة؟', { exact: true }).selectOption({ index: 1 });
        }
        await dialog.getByRole('button', { name: 'حفظ الحصة', exact: true }).click();
        await expect(dialog).toBeHidden();
        await page.getByRole('button', { name: 'تمام، شكرًا', exact: true }).click();
    }
    await saveLesson(3, 'حصة عادية', true);
    await expect(page.getByText('مفيش مبالغ مطلوبة دلوقتي.', { exact: true })).toBeVisible();
    await saveLesson(2, 'مؤجلة');
    await expect(page.getByText('مفيش مبالغ مطلوبة دلوقتي.', { exact: true })).toBeVisible();
    await saveLesson(1, 'تعويضية');
    await expect(page.locator('.book-money-row')).toHaveCount(2);
    await page.screenshot({ path: 'test-results/notebook-ar-desktop.png', fullPage: true });
    await page.getByRole('button', { name: 'استلمت دفعة', exact: true }).first().click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('المبلغ اللي استلمته بالريال', { exact: true }).fill('150');
    await dialog.getByRole('button', { name: 'تأكيد استلام الدفعة', exact: true }).click();
    await expect(dialog).toBeHidden();
    const data = (await (await page.request.get(`/api${new URL(page.url()).pathname}`)).json()).data;
    expect(data.members[0].outstanding).toBe(25000);
    expect(data.members[0].cycle.consumedCredits).toBe(2);
    expect(data.members[2].cycle.consumedCredits).toBe(1);
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.getByRole('heading', { name: 'Attendance and lessons', exact: true })).toBeVisible();
    await page.screenshot({ path: 'test-results/notebook-en-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: 'test-results/notebook-en-mobile.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('.account-toggle').click();
    await page.getByRole('link', { name: 'Revenue', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Revenue', exact: true })).toBeVisible();
    await expect(page.locator('.account-student')).toHaveCount(3);
    await page.locator('.account-toggle').click();
    await page.getByRole('link', { name: 'Lesson register', exact: true }).click();
    await page.screenshot({ path: 'test-results/notebooks-en-mobile.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'العربية', exact: true }).click();
    await page.setViewportSize({ width: 1440, height: 1050 });
    await page.screenshot({ path: 'test-results/notebooks-ar-desktop.png', fullPage: true });
    expect(errors).toEqual([]);
});
