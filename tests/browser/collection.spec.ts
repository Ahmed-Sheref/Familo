import { DateTime } from 'luxon';
import { expect, test } from './fixtures';

test('student accounts group cycles, allocate partial receipts oldest first, retain history and work on mobile', async ({ page, context }) =>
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
                name: 'Collection Teacher',
                email: 'collection-browser@example.test',
                password: 'collection-browser-password-123',
            },
        })).status(),
    ).toBe(201);
    const bookResponse = await page.request.post('/api/notebooks',
    {
        headers,
        data:
        {
            kind: 'group',
            name: 'مجموعة الحسابات',
            subject: 'رياضيات',
            students: [{ fullName: 'آدم محمد' }, { fullName: 'مريم علي' }],
            rules: { mode: 'lessons', quota: 1, price: 40000 },
            requestKey: crypto.randomUUID(),
        },
    });
    expect(bookResponse.status()).toBe(201);
    const bookId = (await bookResponse.json()).data._id;
    const book = (await (await page.request.get(`/api/notebooks/group/${bookId}`)).json()).data;
    for (let i = 0; i < 2; i++)
    {
        const response = await page.request.post(`/api/notebooks/group/${bookId}/lessons`,
        {
            headers,
            data:
            {
                startsAt: DateTime.now().minus({ days: 2 - i }).toUTC().toISO(),
                status: 'completed',
                rows: book.members.map((m: any, index: number) => (
                    { enrollment: m._id, status: i === 1 && index === 1 ? 'absent' : 'present' }
                )),
                requestKey: crypto.randomUUID(),
            },
        });
        expect(response.status()).toBe(201);
    }
    await page.goto('/collection');
    await expect(page.locator('.account-student')).toHaveCount(2);
    await expect(page.getByRole('heading', { name: 'اختار طالب وافتح حسابه', exact: true })).toBeVisible();
    await page.getByLabel('ابحث عن طالب في الإيرادات', { exact: true }).fill('آدم');
    await expect(page.locator('.account-student')).toHaveCount(1);
    await page.getByLabel('ابحث عن طالب في الإيرادات', { exact: true }).fill('');
    await page.getByLabel('اختيار مجموعة للتحصيل', { exact: true }).selectOption(bookId);
    await page.getByRole('button', { name: /آدم محمد/ }).click();
    await expect(page.locator('.account-due-amount')).toContainText('٨٠٠');
    await expect(page.locator('.timeline-invoice')).toHaveCount(2);
    await page.screenshot({ path: 'test-results/familo-collection-account-desktop.png', fullPage: true });
    await page.getByRole('button', { name: 'تسجيل دفعة', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const form = page.getByRole('form', { name: 'تسجيل دفعة للطالب', exact: true });
    await form.getByLabel('المبلغ المستلم', { exact: true }).fill('500');
    await expect(page.locator('.inline-payment-preview strong')).toContainText('٣٠٠');
    const otherTab = await context.newPage();
    await otherTab.goto('about:blank');
    await page.bringToFront();
    await expect(form.getByLabel('المبلغ المستلم', { exact: true })).toHaveValue('500');
    await page.screenshot({ path: 'test-results/familo-collection-inline-payment.png', fullPage: true });
    await form.getByRole('button', { name: 'تأكيد استلام الدفعة', exact: true }).click();
    await expect(form).toBeHidden();
    await expect(page.locator('.account-due-amount')).toContainText('٣٠٠');
    await expect(page.locator('.timeline-payment')).toHaveCount(1);
    await expect(page.locator('.account-timeline > li').first()).toHaveClass(/timeline-payment/);
    const invoices =
        (await (await page.request.get(`/api/invoices?student=${book.members[0].student._id}`)).json()).data
            .sort((a: any, b: any) => a.dueDate.localeCompare(b.dueDate));
    expect(invoices.map((i: any) => i.outstandingAmount)).toEqual([0, 30000]);
    const payments =
        (await (await page.request.get(`/api/payments?student=${book.members[0].student._id}`)).json()).data;
    expect(payments).toHaveLength(1);
    expect(payments[0].allocations.map((a: any) => a.amount)).toEqual([40000, 10000]);
    await page.getByRole('button', { name: 'تفاصيل الدورة والحصص', exact: true }).first().click();
    await expect(page.locator('.cycle-details-body li')).toHaveCount(1);
    await page.reload();
    await expect(page.locator('.account-due-amount')).toContainText('٣٠٠');
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.locator('.collection-history-disclosure > summary').click();
    await expect(page.getByRole('heading', { name: 'Account history', exact: true })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('.account-directory')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Back to student accounts', exact: true })).toBeVisible();
    await page.screenshot({ path: 'test-results/familo-collection-account-mobile.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Back to student accounts', exact: true }).click();
    await expect(page.locator('.account-directory')).toBeVisible();
    await page.getByRole('button', { name: /مريم علي/ }).click();
    await expect(page.locator('.account-due-amount')).toContainText('400');
    await expect(page.locator('.inline-collection-payment')).toHaveCount(0);
    expect(errors).toEqual([]);
});
