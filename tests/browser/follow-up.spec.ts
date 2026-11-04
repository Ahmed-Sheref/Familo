import { DateTime } from 'luxon';
import { expect, test } from './fixtures';

test('teacher copies a bilingual attendance summary, corrects old paid attendance and reverses a receipt on mobile', async ({ page, context }) =>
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
                name: 'معلم المتابعة',
                email: 'followup@example.test',
                password: 'followup-password-123',
            },
        })).status(),
    ).toBe(201);
    const created = await page.request.post('/api/notebooks',
    {
        headers,
        data:
        {
            kind: 'individual',
            name: 'ليلى',
            subject: 'رياضيات',
            students: [{ fullName: 'ليلى' }],
            rules: { mode: 'lessons', quota: 2, price: 40000 },
            requestKey: crypto.randomUUID(),
        },
    });
    expect(created.status()).toBe(201);
    const id = (await created.json()).data._id;
    const book = (await (await page.request.get(`/api/notebooks/individual/${id}`)).json()).data;
    const now = DateTime.now().minus({ days: 4 });
    let postponed = '';
    for (let i = 0; i < 3; i++)
    {
        const response = await page.request.post(`/api/notebooks/individual/${id}/lessons`,
        {
            headers,
            data:
            {
                startsAt: now.plus({ days: i }).toUTC().toISO(),
                status: i === 1 ? 'postponed' : 'completed',
                ...(i === 2 ? { replaces: postponed } : {}),
                notes: 'PRIVATE TEACHER NOTE',
                rows: [{ enrollment: id, status: 'present' }],
                requestKey: crypto.randomUUID(),
            },
        });
        expect(response.status()).toBe(201);
        if (i === 1)
        {
            postponed = (await response.json()).data._id;
        }
    }
    const student = book.members[0].student._id;
    const invoice = (await (await page.request.get(`/api/invoices?student=${student}`)).json()).data[0];
    expect(
        (await page.request.post('/api/payments',
        {
            headers,
            data:
            {
                student,
                amount: 40000,
                paymentDate: new Date().toISOString(),
                method: 'cash',
                notes: '',
                reference: '',
                idempotencyKey: crypto.randomUUID(),
                allocations: [{ invoice: invoice._id, amount: 40000 }],
            },
        })).status(),
    ).toBe(201);
    await page.goto(`/collection?student=${student}`);
    await page.getByRole('button', { name: 'ملخص لولي الأمر', exact: true }).click();
    const summary = page.getByRole('dialog', { name: 'ملخص لولي الأمر', exact: true });
    await expect(summary.getByLabel('نص ملخص الحضور', { exact: true })).toHaveValue(/حصة تعويضية/);
    await summary.getByLabel('الفترة', { exact: true }).selectOption('cycle');
    await summary.getByLabel('الدورة', { exact: true }).selectOption({ index: 1 });
    const text = summary.getByLabel('نص ملخص الحضور', { exact: true });
    await expect(text).toHaveValue(/حصة تعويضية/);
    await expect(text).toHaveValue(/حصة مؤجلة/);
    expect(await text.inputValue()).not.toMatch(/PRIVATE|٤٠٠|40000|سداد|مستحق|ريال/);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await summary.getByRole('button', { name: 'نسخ الرسالة', exact: true }).click();
    await expect(summary.getByRole('button', { name: 'تم نسخ الرسالة', exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('ليلى');
    await page.screenshot({ path: 'test-results/familo-parent-summary-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await summary.getByLabel('لغة الرسالة', { exact: true }).selectOption('en');
    await expect(text).toHaveValue(/Makeup lesson/);
    await page.screenshot({ path: 'test-results/familo-parent-summary-mobile.png', fullPage: true });
    await summary.getByRole('button', { name: 'إغلاق', exact: true }).click();
    await page.getByRole('button', { name: 'مراجعة الحضور', exact: true }).click();
    await page.locator('.attendance-review-row').last().getByRole('button', { name: 'تصحيح', exact: true })
        .click();
    const correction = page.getByRole('dialog', { name: 'تصحيح الحضور', exact: true });
    await correction.getByLabel('سبب التصحيح', { exact: true }).fill('سجلت الحضور بالخطأ');
    await correction.getByRole('button', { name: 'تأكيد التصحيح', exact: true }).click();
    await expect(correction).toBeHidden();
    await page.getByRole('dialog').getByRole('button', { name: 'إغلاق', exact: true }).click();
    await expect(page.locator('.account-detail')).toContainText('الدفعة محفوظة');
    await page.locator('.collection-history-disclosure > summary').click();
    await page.getByRole('button', { name: 'تصحيح الدفعة', exact: true }).click();
    const reverse = page.getByRole('dialog', { name: 'تصحيح دفعة مسجلة', exact: true });
    await reverse.getByLabel('سبب التصحيح', { exact: true }).fill('تم تسجيلها لحساب غير صحيح');
    await reverse.getByRole('button', { name: 'تأكيد إلغاء أثر الدفعة', exact: true }).click();
    await expect(reverse).toBeHidden();
    await expect(page.locator('.account-timeline')).toContainText('دفعة أُلغي أثرها');
    const updated = (await (await page.request.get(`/api/invoices/${invoice._id}`)).json()).data;
    expect(updated.paidAmount).toBe(0);
    expect(updated.status).toBe('void');
    expect(errors).toEqual([]);
});

test('backup upload previews data and restores the selected workspace after explicit confirmation', async ({ page }) =>
{
    const headers = { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' };
    await page.goto('/login');
    expect(
        (await page.request.post('/api/auth/register',
        {
            headers,
            data:
            {
                name: 'Backup Teacher',
                email: 'backup-browser@example.test',
                password: 'backup-browser-password-123',
            },
        })).status(),
    ).toBe(201);
    const snapshot = (await (await page.request.get('/api/backups/export')).json()).data;
    expect(
        (await page.request.post('/api/students',
        {
            headers,
            data: { fullName: 'After snapshot', phone: '0501234567' },
        })).status(),
    ).toBe(201);
    await page.goto('/settings');
    await page.locator('.backup-upload input').setInputFiles(
        { name: 'familo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(snapshot)) },
    );
    const dialog = page.getByRole('dialog', { name: 'مراجعة استعادة النسخة', exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'استعادة البيانات', exact: true })).toBeDisabled();
    await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button', { name: 'استعادة البيانات', exact: true }).click();
    await expect(dialog).toBeHidden();
    expect((await (await page.request.get('/api/students')).json()).meta.total).toBe(0);
    expect((await (await page.request.get('/api/backups')).json()).data.length).toBeGreaterThan(0);
    expect((await page.request.get('/api/auth/me')).status()).toBe(200);
});

test('an existing student joins a group and its teacher postpones, schedules a makeup and stops future lessons', async ({ page }) =>
{
    const headers = { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' };
    await page.goto('/login');
    expect(
        (await page.request.post('/api/auth/register',
        {
            headers,
            data:
            {
                name: 'Schedule actions',
                email: 'schedule-actions@example.test',
                password: 'schedule-actions-password-123',
            },
        })).status(),
    ).toBe(201);
    expect(
        (await page.request.post('/api/students',
        {
            headers,
            data: { fullName: 'طالب مسجل', phone: '0501234567' },
        })).status(),
    ).toBe(201);
    await page.goto('/notebooks');
    await page.getByRole('button', { name: 'إضافة مجموعة أو طالب', exact: true }).first().click();
    let dialog = page.getByRole('dialog');
    await expect(dialog.locator('.existing-students')).toHaveAttribute('open', '');
    await dialog.getByRole('checkbox', { name: /طالب مسجل/ }).check();
    await dialog.getByLabel('اسم المجموعة', { exact: true }).fill('مجموعة المسجلين');
    await dialog.getByLabel('المادة', { exact: true }).fill('رياضيات');
    await dialog.getByLabel('مبلغ الدورة بالريال', { exact: true }).fill('400');
    await dialog.getByRole('button', { name: 'عرض الحصص', exact: true }).click();
    await expect(dialog).toBeHidden();
    expect((await (await page.request.get('/api/students')).json()).meta.total).toBe(1);
    const book = (await (await page.request.get('/api/notebooks')).json()).data.books[0];
    const start = DateTime.now().setZone('Asia/Riyadh').plus({ days: 1 }).set(
        { hour: 10, minute: 0, second: 0, millisecond: 0 },
    );
    const created = await page.request.post('/api/notebook-schedule',
    {
        headers,
        data:
        {
            kind: 'group',
            book: book._id,
            startsAt: start.toUTC().toISO(),
            duration: 60,
            repeatWeeks: 3,
            requestKey: crypto.randomUUID(),
        },
    });
    expect(created.status()).toBe(201);
    const lessons = (await created.json()).data;
    await page.goto('/schedule');
    await page.getByLabel('اختار يوم', { exact: true }).fill(start.toISODate()!);
    await page.getByRole('button', { name: 'تعديل الموعد', exact: true }).click();
    await page.getByRole('button', { name: 'تأجيل الحصة', exact: true }).click();
    dialog = page.getByRole('dialog', { name: 'تأجيل الحصة', exact: true });
    await dialog.getByLabel('السبب (اختياري)', { exact: true }).fill('ظرف طارئ عند المدرس');
    await dialog.getByRole('checkbox', { name: 'سأحدد الموعد لاحقًا', exact: true }).check();
    await dialog.getByRole('button', { name: 'تأكيد', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.locator('.schedule-actions-menu summary').click();
    await page.getByRole('button', { name: 'حصة تعويضية', exact: true }).click();
    dialog = page.getByRole('dialog', { name: 'حصة تعويضية', exact: true });
    await dialog.getByLabel('موعد التعويض', { exact: true }).fill(
        start.plus({ days: 1 }).toFormat("yyyy-MM-dd'T'HH:mm"),
    );
    await dialog.getByRole('button', { name: 'تأكيد', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: 'حصة تعويضية', exact: true })).toHaveCount(0);
    await page.getByLabel('اختار يوم', { exact: true }).fill(start.plus({ weeks: 1 }).toISODate()!);
    await page.getByRole('button', { name: 'تعديل الموعد', exact: true }).click();
    await page.getByRole('button', { name: 'إلغاء الحصة', exact: true }).click();
    dialog = page.getByRole('dialog', { name: 'إلغاء الحصة', exact: true });
    await dialog.getByRole('combobox').selectOption('following');
    await dialog.getByLabel('السبب (اختياري)', { exact: true }).fill('إيقاف باقي التكرار');
    await dialog.getByRole('button', { name: 'تأكيد', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect((await (await page.request.get(`/api/sessions/${lessons[2]._id}`)).json()).data.status).toBe(
        'cancelled',
    );
});
