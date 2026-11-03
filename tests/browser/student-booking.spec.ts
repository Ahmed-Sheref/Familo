import { expect, test } from './fixtures';

test('a newly added student books weekly lessons directly and a group accepts optional details and multiple subjects', async ({ page }) =>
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
                name: 'مدرس الحجز المباشر',
                email: 'direct-booking@example.test',
                password: 'direct-booking-password-123',
            },
        })).status(),
    ).toBe(201);
    await page.goto('/students');
    await page.getByRole('button', { name: 'إضافة طالب', exact: true }).click();
    let dialog = page.getByRole('dialog');
    await dialog.getByLabel('اسم الطالب', { exact: true }).fill('طالب جديد');
    await dialog.getByRole('button', { name: 'حفظ البيانات', exact: true }).click();
    await expect(dialog).toBeHidden();
    const student = (await (await page.request.get('/api/students')).json()).data[0];
    await page.goto('/schedule');
    await page.getByRole('button', { name: 'تعديل الجدول الأسبوعي', exact: true }).click();
    const planner = page.locator('.week-agenda');
    await planner.getByRole('button', { name: 'إضافة موعد يوم السبت', exact: true }).click();
    dialog = page.getByRole('form', { name: 'إضافة مواعيد للأسبوع', exact: true });
    await dialog.getByLabel('الحصة لمين؟', { exact: true }).selectOption(`student:${student._id}`);
    await expect(dialog.getByRole('region', { name: 'تجهيز سجل الحصص', exact: true })).toBeVisible();
    await expect(dialog.getByLabel('المادة', { exact: true })).not.toHaveAttribute('required');
    await dialog.getByLabel('الدفع بعد كام حصة؟', { exact: true }).fill('3');
    await dialog.getByLabel('مبلغ الدورة بالريال', { exact: true }).fill('150');
    await dialog.getByRole('checkbox', { name: 'الاثنين', exact: true }).check();
    await dialog.getByRole('button', { name: 'إضافة المواعيد للأسبوع', exact: true }).click();
    await expect(dialog).toBeHidden();
    await page.getByLabel('عدد أسابيع الجدول', { exact: true }).selectOption('2');
    let saving = page.waitForResponse(response =>
        response.url().endsWith('/api/weekly-planner') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /^حفظ المواعيد \(/ }).click();
    expect((await saving).status()).toBe(201);
    expect((await (await saving).json()).data).toHaveLength(4);
    expect((await (await page.request.get('/api/students')).json()).meta.total).toBe(1);
    await expect(page.locator('.week-entry.is-draft')).toHaveCount(0);
    await page.getByRole('button', { name: 'العودة للجدول اليومي', exact: true }).click();
    await page.getByRole('button', { name: 'تسجيل الحضور', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'تأكيد الحضور وحساب الحصة', exact: true })
        .click();
    await expect(
        page.getByRole('region', { name: 'ملخص الحصة المسجلة', exact: true }).getByRole('progressbar'),
    ).toHaveAttribute('aria-valuenow', '1');
    await page.goto('/groups');
    await page.getByRole('button', { name: 'مجموعة جديدة', exact: true }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('اسم المجموعة', { exact: true }).fill('مجموعة اختيارية');
    await expect(dialog.getByLabel('الحد الأقصى للطلاب (اختياري)', { exact: true })).toHaveValue('');
    await dialog.getByRole('button', { name: 'حفظ البيانات', exact: true }).click();
    await expect(dialog).toBeHidden();
    let group = (await (await page.request.get('/api/groups')).json()).data[0];
    expect(group.capacity).toBeNull();
    expect(group.subjects).toEqual([]);
    await page.goto('/groups');
    await page.getByRole('button', { name: 'تعديل مجموعة اختيارية', exact: true }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('المادة', { exact: true }).fill('رياضيات');
    await dialog.getByRole('button', { name: 'إضافة مادة', exact: true }).click();
    await dialog.getByLabel('المادة 2', { exact: true }).fill('علوم');
    await dialog.getByRole('button', { name: 'حفظ البيانات', exact: true }).click();
    await expect(dialog).toBeHidden();
    group = (await (await page.request.get(`/api/groups/${group._id}`)).json()).data;
    expect(group.subjects).toEqual(['رياضيات', 'علوم']);
    await page.goto('/schedule');
    await page.getByRole('button', { name: 'تعديل الجدول الأسبوعي', exact: true }).click();
    await planner.getByRole('button', { name: 'إضافة موعد يوم الأربعاء', exact: true }).click();
    dialog = page.getByRole('form', { name: 'إضافة مواعيد للأسبوع', exact: true });
    await dialog.getByLabel('الحصة لمين؟', { exact: true }).selectOption(group._id);
    await expect(dialog.getByRole('checkbox', { name: 'طالب جديد', exact: true })).toBeVisible();
    await dialog.getByRole('checkbox', { name: 'طالب جديد', exact: true }).check();
    await dialog.getByLabel('مبلغ الدورة بالريال', { exact: true }).fill('200');
    await dialog.getByRole('button', { name: 'إضافة المواعيد للأسبوع', exact: true }).click();
    await expect(dialog).toBeHidden();
    await page.getByLabel('عدد أسابيع الجدول', { exact: true }).selectOption('1');
    saving = page.waitForResponse(response =>
        response.url().endsWith('/api/weekly-planner') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /^حفظ المواعيد \(/ }).click();
    expect((await saving).status()).toBe(201);
    const saved = (await (await saving).json()).data;
    expect(saved[0].subjects).toEqual(['رياضيات', 'علوم']);
    const detail = (await (await page.request.get(`/api/notebooks/group/${group._id}`)).json()).data;
    expect(detail.members).toHaveLength(1);
    expect(detail.members[0].student._id).toBe(student._id);
    expect(detail.members[0].cycle).toBeFalsy();
    expect(errors).toEqual([]);
});
