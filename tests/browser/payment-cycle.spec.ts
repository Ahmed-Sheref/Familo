import { DateTime } from 'luxon';
import { expect, test } from './fixtures';

test('receiving full payment preserves attendance and the next cycle, with a simple receipt and due list', async ({ page }) =>
{
    await page.goto('/login');
    const headers = { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' };
    expect(
        (await page.request.post('/api/auth/register',
        {
            headers,
            data:
            {
                name: 'مدرس الدفع البسيط',
                email: 'simple-payment-cycle@example.test',
                password: 'simple-payment-cycle-123',
            },
        })).status(),
    ).toBe(201);
    const response = await page.request.post('/api/notebooks',
    {
        headers,
        data:
        {
            kind: 'group',
            name: 'مجموعة الدفع',
            students: [{ fullName: 'طالب الدفع' }],
            rules: { mode: 'lessons', quota: 2, price: 20000 },
            requestKey: crypto.randomUUID(),
        },
    });
    expect(response.status()).toBe(201);
    const bookId = (await response.json()).data._id;
    const read = async () => (await (await page.request.get(`/api/notebooks/group/${bookId}`)).json()).data;
    const member = (await read()).members[0];
    const attend = async (index: number) =>
    {
        const lesson = await page.request.post(`/api/notebooks/group/${bookId}/lessons`,
        {
            headers,
            data:
            {
                startsAt: DateTime.now().minus({ days: 6 - index }).startOf('day').plus({ hours: 12 }).toUTC()
                    .toISO(),
                status: 'completed',
                rows: [{ enrollment: member._id, status: 'present' }],
                requestKey: crypto.randomUUID(),
            },
        });
        expect(lesson.status()).toBe(201);
    };
    await attend(0);
    await attend(1);
    await attend(2);
    const before = (await read()).members[0];
    expect(before.cycle.consumedCredits).toBe(1);
    expect(before.outstanding).toBe(20000);
    await page.goto('/collection');
    await expect(page.locator('.account-student')).toHaveCount(1);
    await page.getByRole('button', { name: /طالب الدفع/ }).click();
    await expect(page.locator('.collection-next-cycle')).toContainText('حضر ١ من ٢');
    await expect(page.locator('.collection-history-disclosure')).not.toHaveAttribute('open');
    await page.getByRole('button', { name: 'تسجيل دفعة', exact: true }).click();
    const form = page.getByRole('form', { name: 'تسجيل دفعة للطالب', exact: true });
    await expect(form.getByLabel('المبلغ المستلم', { exact: true })).toHaveValue('200');
    await expect(form.getByLabel('تاريخ الاستلام', { exact: true })).toBeHidden();
    await form.getByRole('button', { name: 'تأكيد استلام الدفعة', exact: true }).click();
    await expect(form).toBeHidden();
    await expect(page.locator('.collection-confirmation')).toContainText('تم استلام');
    await expect(page.locator('.account-due-amount')).toContainText('٠');
    const paid = (await read()).members[0];
    expect(paid.cycle._id).toBe(before.cycle._id);
    expect(paid.cycle.consumedCredits).toBe(1);
    expect(paid.cycle.remainingCredits).toBe(1);
    expect(paid.outstanding).toBe(0);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.screenshot({ path: 'test-results/simple-payment-received-ar.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'الرجوع لقائمة الطلاب', exact: true }).click();
    await expect(page.locator('.account-student')).toHaveCount(0);
    await page.getByRole('button', { name: 'كل الطلاب', exact: true }).click();
    await expect(page.locator('.account-student')).toHaveCount(1);
    await page.getByRole('button', { name: /طالب الدفع/ }).click();
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await expect(page.locator('.collection-next-cycle')).toContainText('Attended 1 of 2');
    await attend(3);
    const after = (await read()).members[0];
    expect(after.cycle._id).toBe(before.cycle._id);
    expect(after.cycle.consumedCredits).toBe(2);
    expect(after.outstanding).toBe(20000);
    const bills = (await (await page.request.get('/api/invoices')).json()).data;
    expect(bills).toHaveLength(2);
    expect(bills.filter((bill: any) => bill.status === 'paid')).toHaveLength(1);
    expect(bills.filter((bill: any) => bill.status === 'unpaid')).toHaveLength(1);
    const payments = (await (await page.request.get('/api/payments')).json()).data;
    expect(payments).toHaveLength(1);
});
