import { DateTime } from 'luxon';
import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures';

const headers = { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' };

test('daily lesson options postpone directly to a new time and multiple subjects still count as one lesson', async ({ page }) =>
{
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/login');
    expect(
        (await page.request.post('/api/auth/register',
        {
            headers,
            data:
            {
                name: 'مدرس المواد',
                email: 'subjects-actions@example.test',
                password: 'subjects-actions-password-123',
            },
        })).status(),
    ).toBe(201);
    await page.goto('/notebooks');
    await page.getByRole('button', { name: 'إضافة مجموعة أو طالب', exact: true }).first().click();
    let dialog = page.getByRole('dialog');
    await dialog.getByLabel('اسم المجموعة', { exact: true }).fill('مجموعة المواد');
    await dialog.getByLabel('المادة', { exact: true }).fill('رياضيات');
    await dialog.getByRole('button', { name: 'إضافة مادة', exact: true }).click();
    await dialog.getByLabel('المادة 2', { exact: true }).fill('علوم');
    await dialog.getByRole('button', { name: 'إضافة مادة', exact: true }).click();
    await dialog.getByLabel('المادة 3', { exact: true }).fill('إنجليزي');
    await dialog.getByLabel('أسماء طلاب جدد، كل اسم في سطر', { exact: true }).fill('عمر\nليلى');
    await dialog.getByLabel('الدفع بعد كام حصة؟', { exact: true }).fill('2');
    await dialog.getByLabel('مبلغ الدورة بالريال', { exact: true }).fill('200');
    await dialog.getByRole('button', { name: 'عرض الحصص', exact: true }).click();
    await expect(dialog).toBeHidden();
    const book = (await (await page.request.get('/api/notebooks')).json()).data.books[0];
    expect(book.subjects).toEqual(['رياضيات', 'علوم', 'إنجليزي']);
    const start = DateTime.now().setZone('Asia/Riyadh').plus({ days: 1 }).set(
        { hour: 16, minute: 0, second: 0, millisecond: 0 },
    );
    await page.goto('/schedule');
    await page.getByRole('button', { name: 'إضافة موعد', exact: true }).first().click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('الحصة لمين؟', { exact: true }).selectOption(`group:${book._id}`);
    await dialog.getByLabel('مدة الحصة', { exact: true }).selectOption('90');
    await dialog.getByLabel('موعد الحصة', { exact: true }).fill(start.toFormat("yyyy-MM-dd'T'HH:mm"));
    await expect(dialog.getByLabel('المادة 3', { exact: true })).toHaveValue('إنجليزي');
    await dialog.getByRole('button', { name: 'حفظ الموعد', exact: true }).click();
    await expect(dialog).toBeHidden();
    await page.locator('.schedule-card .schedule-actions-menu summary').click();
    await page.getByRole('button', { name: 'تأجيل الحصة', exact: true }).click();
    dialog = page.getByRole('dialog', { name: 'تأجيل الحصة', exact: true });
    const replacement = start.plus({ days: 2 });
    await dialog.getByLabel('الموعد الجديد', { exact: true }).fill(
        replacement.toFormat("yyyy-MM-dd'T'HH:mm"),
    );
    await page.screenshot({ path: 'test-results/familo-postpone-with-new-time.png', fullPage: true });
    await dialog.getByRole('button', { name: 'حفظ التأجيل والموعد الجديد', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.schedule-card')).toContainText('الموعد البديل');
    await page.getByRole('button', { name: 'عرض الموعد الجديد', exact: true }).click();
    await expect(page.locator('.schedule-card')).toContainText('علوم');
    await expect(page.locator('.schedule-time')).toContainText('٩٠');
    await page.getByRole('button', { name: 'تسجيل الحضور', exact: true }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /الكل حاضر/ }).click();
    await dialog.getByRole('button', { name: 'تأكيد الحضور وحساب الحصة', exact: true }).click();
    await expect(dialog).toBeHidden();
    const feedback = page.getByRole('region', { name: 'ملخص الحصة المسجلة', exact: true });
    await expect(feedback.getByRole('progressbar')).toHaveCount(2);
    for (const progress of await feedback.getByRole('progressbar').all())
    {
        await expect(progress).toHaveAttribute('aria-valuenow', '1');
    }
    await feedback.getByRole('button', { name: 'تمام، شكرًا', exact: true }).click();
    const second = start.plus({ days: 4 });
    expect(
        (await page.request.post('/api/notebook-schedule',
        {
            headers,
            data:
            {
                kind: 'group',
                book: book._id,
                startsAt: second.toUTC().toISO(),
                duration: 90,
                subjects: ['رياضيات', 'علوم'],
                requestKey: crypto.randomUUID(),
            },
        })).status(),
    ).toBe(201);
    await page.getByLabel('اختار يوم', { exact: true }).fill(second.toISODate()!);
    await page.locator('.schedule-card .schedule-actions-menu summary').click();
    await page.getByRole('button', { name: 'إلغاء الحصة', exact: true }).click();
    await page.getByRole('dialog', { name: 'إلغاء الحصة', exact: true }).getByRole('button',
    {
        name: 'تأكيد',
        exact: true,
    }).click();
    await expect(page.locator('.schedule-card')).toContainText('ملغاة');
    const saved = (await (await page.request.get(`/api/notebooks/group/${book._id}`)).json()).data;
    expect(saved.members.map((member: any) => member.cycle.consumedCredits)).toEqual([1, 1]);
    await page.goto('/settings');
    await expect(page.locator('.settings-list')).toContainText('السعودية — الرياض');
    await expect(page.locator('main')).not.toContainText('Asia/Riyadh');
    await expect(page.locator('main')).not.toContainText('Africa/Cairo');
    expect(errors).toEqual([]);
});

test('reports present real revenue and attendance with group filters, friendly invoice labels and a readable export', async ({ page }) =>
{
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/login');
    expect(
        (await page.request.post('/api/auth/register',
        {
            headers,
            data:
            {
                name: 'مدرس التقارير',
                email: 'reports-design@example.test',
                password: 'reports-design-password-123',
            },
        })).status(),
    ).toBe(201);
    const now = DateTime.now().setZone('Asia/Riyadh');
    async function group(name: string, price: number, students: any[])
    {
        const response = await page.request.post('/api/notebooks',
        {
            headers,
            data:
            {
                kind: 'group',
                name,
                subject: name,
                students,
                rules: { mode: 'lessons', quota: 1, price },
                requestKey: crypto.randomUUID(),
            },
        });
        expect(response.status()).toBe(201);
        const id = (await response.json()).data._id;
        return (await (await page.request.get(`/api/notebooks/group/${id}`)).json()).data;
    }
    const mathematics = await group('الرياضيات', 20000, [{ fullName: 'عمر' }, { fullName: 'ليلى' }]);
    const omar = mathematics.members.find((member: any) => member.student.fullName === 'عمر').student._id;
    const layla = mathematics.members.find((member: any) => member.student.fullName === 'ليلى').student._id;
    const science = await group('العلوم', 30000, [{ student: omar }]);
    for (
        const [book, days, duration, absent] of [[mathematics, 6, 90, false], [science, 4, 60, false], [
            mathematics,
            2,
            60,
            true,
        ]] as const
    )
    {
        expect(
            (await page.request.post(`/api/notebooks/group/${book._id}/lessons`,
            {
                headers,
                data:
                {
                    startsAt: now.minus({ days }).toUTC().toISO(),
                    status: 'completed',
                    duration,
                    rows: book.members.map((member: any) => (
                        {
                            enrollment: member._id,
                            status: absent && member.student.fullName === 'ليلى' ? 'absent' : 'present',
                        }
                    )),
                    requestKey: crypto.randomUUID(),
                },
            })).status(),
        ).toBe(201);
    }
    const invoices = (await (await page.request.get('/api/invoices?limit=100')).json()).data;
    const omarMath =
        invoices.filter((invoice: any) =>
            invoice.student._id === omar && invoice.subscription.enrollment.group._id === mathematics._id
        ).sort((a: any, b: any) => a.invoiceDate.localeCompare(b.invoiceDate))[0];
    const omarScience = invoices.find((invoice: any) =>
        invoice.subscription.enrollment.group._id === science._id
    );
    const laylaInvoice = invoices.find((invoice: any) => invoice.student._id === layla);
    for (
        const [student, amount, allocations, days] of [[omar, 50000, [
            { invoice: omarMath._id, amount: 20000 },
            { invoice: omarScience._id, amount: 30000 },
        ], 2], [layla, 10000, [
            { invoice: laylaInvoice._id, amount: 10000 },
        ], 0]] as const
    )
    {
        expect(
            (await page.request.post('/api/payments',
            {
                headers,
                data:
                {
                    student,
                    amount,
                    allocations,
                    paymentDate: now.minus({ days }).toUTC().toISO(),
                    method: 'cash',
                    notes: '',
                    reference: '',
                    idempotencyKey: crypto.randomUUID(),
                },
            })).status(),
        ).toBe(201);
    }
    await page.goto('/payments');
    await expect(page.locator('main table')).toContainText('دورة');
    await expect(page.locator('main table')).not.toContainText(omarMath._id.slice(-6));
    await page.goto('/reports');
    await page.getByRole('button', { name: 'تصفية التقرير', exact: true }).click();
    await page.getByLabel('من تاريخ', { exact: true }).fill(now.minus({ days: 7 }).toISODate()!);
    await page.getByRole('button', { name: 'عرض النتائج', exact: true }).click();
    await expect(page.locator('.report-metric-income > strong')).toContainText('٦٠٠');
    await expect(page.locator('.report-donut-label > strong')).toContainText('٨٠');
    await expect(page.getByRole('tablist', { name: 'نوع التقرير', exact: true }).getByRole('tab'))
        .toHaveCount(3);
    await page.screenshot({ path: 'test-results/familo-reports-desktop.png', fullPage: true });
    await page.getByRole('button', { name: 'تصفية التقرير', exact: true }).click();
    await page.getByLabel('تصفية حسب المجموعة', { exact: true }).selectOption(mathematics._id);
    await page.getByRole('button', { name: 'عرض النتائج', exact: true }).click();
    await expect(page.locator('.report-metric-income > strong')).toContainText('٣٠٠');
    await expect(page.locator('.report-active-filters')).toContainText('الرياضيات');
    await page.getByRole('button', { name: 'English', exact: true }).click();
    const pendingDownload = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download report', exact: true }).click();
    const downloaded = await pendingDownload;
    const contents = await readFile((await downloaded.path())!, 'utf8');
    expect(contents).toContain('Student');
    expect(contents).toContain('"200"');
    expect(contents).not.toContain('"500"');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: 'test-results/familo-reports-mobile-en.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Clear group filter', exact: true }).click();
    await expect(page.locator('.report-metric-income > strong')).toContainText('600');
    expect(errors).toEqual([]);
});
