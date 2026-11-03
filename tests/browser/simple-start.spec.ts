import { DateTime } from 'luxon';
import { expect, test } from './fixtures';

for (const language of ['ar', 'en'] as const)
{
    test(`a new teacher follows one next step from student to booking and attendance in ${language}`, async ({ page }) =>
    {
        await page.setViewportSize({ width: 390, height: 844 });
        const text = (ar: string, en: string) => language === 'ar' ? ar : en;
        const errors: string[] = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('/login');
        expect(
            (await page.request.post('/api/auth/register',
            {
                headers: { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' },
                data:
                {
                    name: 'Simple Teacher',
                    email: `simple-start-${language}@example.test`,
                    password: 'simple-start-password-123',
                },
            })).status(),
        ).toBe(201);
        await page.goto('/');
        if (language === 'en')
        {
            await page.getByRole('button', { name: 'English', exact: true }).click();
        }
        await expect(
            page.getByRole('heading', { name: text('ابدأ بطلابك', 'Start with your students'), exact: true }),
        ).toBeVisible();
        await expect(page.locator('.home-start-choices > button')).toHaveCount(2);
        await expect(page.locator('.home-core-links')).toHaveCount(0);
        await page.screenshot({ path: `test-results/simple-home-empty-${language}.png`, fullPage: true });
        for (const width of [320, 768, 1440])
        {
            await page.setViewportSize({ width, height: 900 });
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        }
        await page.screenshot(
            { path: `test-results/simple-home-empty-desktop-${language}.png`, fullPage: true },
        );
        await page.setViewportSize({ width: 390, height: 844 });
        await page.getByRole('button',
        {
            name: text('أضيف طالب فردي', 'Add an individual student'),
            exact: true,
        }).click();
        let dialog = page.getByRole('dialog');
        await expect(dialog.getByLabel(text('اسم ولي الأمر', 'Guardian name'), { exact: true })).toBeHidden();
        await dialog.getByLabel(text('اسم الطالب', 'Student name'), { exact: true }).fill('Omar');
        await dialog.getByRole('button', { name: text('حفظ البيانات', 'Save details'), exact: true }).click();
        await expect(dialog).toBeHidden();
        await expect(
            page.getByRole('heading', { name: text('احجز موعد حصتك', 'Book your lesson time'), exact: true }),
        ).toBeVisible();
        const student = (await (await page.request.get('/api/students')).json()).data[0];
        await page.locator('.home-next-action').click();
        dialog = page.getByRole('dialog');
        await expect(dialog.getByLabel(text('الحصة لمين؟', 'Who is this lesson for?'), { exact: true }))
            .toHaveValue(`individual:student:${student._id}`);
        await dialog.getByLabel(text('الدفع بعد كام حصة؟', 'Payment after how many lessons?'),
        {
            exact: true,
        }).fill('2');
        await dialog.getByLabel(text('مبلغ الدورة بالريال', 'Amount per cycle (SAR)'), { exact: true }).fill(
            '150',
        );
        await dialog.getByRole('button', { name: text('حفظ الموعد', 'Save lesson time'), exact: true })
            .click();
        await expect(dialog).toBeHidden();
        expect((await (await page.request.get('/api/students')).json()).meta.total).toBe(1);
        expect((await (await page.request.get('/api/invoices')).json()).meta.total).toBe(0);
        await page.locator('.notebook-navigation').getByRole('link',
        {
            name: text('الرئيسية', 'Home'),
            exact: true,
        }).click();
        await expect(
            page.getByRole('heading',
            {
                name: text('سجّل حضور حصتك', 'Record your lesson’s attendance'),
                exact: true,
            }),
        ).toBeVisible();
        await expect(page.locator('.home-lesson')).toHaveCount(1);
        await page.screenshot({ path: `test-results/simple-home-ready-${language}.png`, fullPage: true });
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.screenshot(
            { path: `test-results/simple-home-ready-desktop-${language}.png`, fullPage: true },
        );
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('.home-next-action').click();
        dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button',
        {
            name: text('تأكيد الحضور وحساب الحصة', 'Confirm attendance and count lesson'),
            exact: true,
        }).click();
        await expect(dialog).toBeHidden();
        await page.getByRole('button', { name: text('تمام، شكرًا', 'Done, thank you'), exact: true }).click();
        await page.locator('.notebook-navigation').getByRole('link',
        {
            name: text('الرئيسية', 'Home'),
            exact: true,
        }).click();
        await expect(page.locator('.home-lesson')).toHaveCount(0);
        await expect(
            page.getByRole('heading', { name: text('احجز موعد حصتك', 'Book your lesson time'), exact: true }),
        ).toBeVisible();
        const session = (await (await page.request.get('/api/sessions')).json()).data[0];
        await page.goto(`/schedule?attendance=${session._id}`);
        await expect(page.getByRole('heading', { name: text('جدول الحصص', 'Lesson schedule'), exact: true }))
            .toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        expect((await (await page.request.get('/api/attendance')).json()).meta.total).toBe(1);
        expect((await (await page.request.get('/api/invoices')).json()).meta.total).toBe(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect(errors).toEqual([]);
    });
}

test('a teacher can create their first group from home and a failed data load never offers a false empty account', async ({ page }) =>
{
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login');
    expect(
        (await page.request.post('/api/auth/register',
        {
            headers: { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' },
            data:
            {
                name: 'Group Starter',
                email: 'group-starter-home@example.test',
                password: 'group-starter-password-123',
            },
        })).status(),
    ).toBe(201);
    await page.goto('/');
    await page.getByRole('button', { name: 'أعمل مجموعة', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('اسم المجموعة', { exact: true }).fill('أول مجموعة');
    await dialog.getByLabel('أسماء طلاب جدد، كل اسم في سطر', { exact: true }).fill('عمر\nليلى');
    await dialog.getByRole('button', { name: 'حفظ البيانات', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/groups\/[a-f\d]{24}$/);
    const group = new URL(page.url()).pathname.split('/').pop();
    await expect(page.locator('main .page-actions > .primary')).toHaveText('حجز حصة للمجموعة');
    await expect(page.locator('main')).not.toContainText('لا يوجد اشتراك سارٍ');
    await page.route(
        '**/api/students?status=active&limit=2',
        route =>
            route.fulfill({ status: 503, json: { success: false, error: { message: 'تعذر تحميل الطلاب' } } }),
    );
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'إعادة المحاولة', exact: true })).toBeVisible();
    await expect(page.locator('.home-start-choices')).toHaveCount(0);
    await page.unroute('**/api/students?status=active&limit=2');
    await page.getByRole('button', { name: 'إعادة المحاولة', exact: true }).click();
    await expect(page.locator('.home-next-action')).toHaveAttribute('href', `/schedule?group=${group}`);
    await page.route(
        '**/api/notebook-schedule?**',
        route =>
            route.fulfill(
                {
                    json:
                    {
                        success: true,
                        data: [
                            {
                                _id: '000000000000000000000099',
                                title: 'موعد قائم',
                                status: 'scheduled',
                                type: 'individual',
                                startsAt: DateTime.now().toUTC().toISO(),
                            },
                        ],
                    },
                },
            ),
    );
    await page.reload();
    await expect(page.locator('.home-next-action')).toHaveAttribute(
        'href',
        '/sessions/000000000000000000000099',
    );
    await expect(page.locator('.home-lesson').getByRole('link', { name: 'فتح الحصة', exact: true }))
        .toBeVisible();
});

test('home guides collection after a completed cycle and keeps partial receipts actionable until settled', async ({ page }) =>
{
    await page.setViewportSize({ width: 390, height: 844 });
    const headers = { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' };
    await page.goto('/login');
    expect(
        (await page.request.post('/api/auth/register',
        {
            headers,
            data:
            {
                name: 'Collection Starter',
                email: 'collection-home-start@example.test',
                password: 'collection-home-password-123',
            },
        })).status(),
    ).toBe(201);
    const book =
        (await (await page.request.post('/api/notebooks',
        {
            headers,
            data:
            {
                kind: 'individual',
                name: 'Sam',
                students: [{ fullName: 'Sam' }],
                rules: { mode: 'lessons', quota: 1, price: 15000 },
                requestKey: crypto.randomUUID(),
            },
        })).json()).data;
    expect(
        (await page.request.post(`/api/notebooks/individual/${book._id}/lessons`,
        {
            headers,
            data:
            {
                startsAt: DateTime.now().toUTC().toISO(),
                status: 'completed',
                rows: [{ enrollment: book._id, status: 'present' }],
                requestKey: crypto.randomUUID(),
            },
        })).status(),
    ).toBe(201);
    await page.goto('/');
    for (const amount of ['50', '100'])
    {
        await expect(page.locator('.home-next-action')).toHaveText('تحصيل دفعة');
        await page.locator('.home-next-action').click();
        await expect(page.locator('.account-person')).toBeVisible();
        await page.getByRole('button', { name: 'تسجيل دفعة', exact: true }).click();
        const receipt = page.locator('.inline-collection-payment');
        await receipt.getByLabel('المبلغ المستلم', { exact: true }).fill(amount);
        await receipt.getByRole('button', { name: 'تأكيد استلام الدفعة', exact: true }).click();
        await expect(receipt).toBeHidden();
        await page.locator('.notebook-navigation').getByRole('link', { name: 'الرئيسية', exact: true })
            .click();
    }
    await expect(page.locator('.home-next-action')).toHaveText('حجز حصة');
    expect((await (await page.request.get('/api/invoices')).json()).data[0].outstandingAmount).toBe(0);
});
