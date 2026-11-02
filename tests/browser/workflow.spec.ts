import { DateTime } from 'luxon';
import { expect, test } from './fixtures';
test('login also works from the numeric loopback URL shown by Vite', async ({ page }) =>
{
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('http://127.0.0.1:5187/login');
    await page.getByLabel('البريد الإلكتروني').fill('browser@example.test');
    await page.getByLabel('كلمة المرور', { exact: true }).fill('browser-tests-only-password');
    const responsePromise = page.waitForResponse(
        (response) => response.url().endsWith('/api/auth/login') && response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'الدخول إلى مساحتي' }).click();
    expect((await responsePromise).status()).toBe(200);
    await expect(page.getByRole('heading', { name: 'تحب تبدأ بإيه؟', exact: true })).toBeVisible();
    expect((await page.request.get('http://127.0.0.1:5187/api/auth/me')).status()).toBe(200);
    expect(errors).toEqual([]);
});
test('teacher workflow persists students, enrollment, credits, attendance and partial payment; mobile works', async ({ page }) =>
{
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.goto('/');
    await expect(page).toHaveURL(/login/);
    await page.getByLabel('البريد الإلكتروني').fill('browser@example.test');
    await page.getByLabel('كلمة المرور', { exact: true }).fill('browser-tests-only-password');
    await page.getByRole('button', { name: 'الدخول إلى مساحتي' }).click();
    await expect(page.getByRole('heading', { name: 'تحب تبدأ بإيه؟', exact: true })).toBeVisible();
    await page.screenshot({ path: 'test-results/dashboard-empty-desktop.png', fullPage: true });
    await page.locator('.account-toggle').click();
    await page.getByRole('link', { name: 'الطلاب', exact: true }).click();
    await page.getByRole('button', { name: 'إضافة طالب', exact: true }).click();
    let dialog = page.getByRole('dialog');
    await dialog.getByLabel('اسم الطالب').fill('مريم أحمد');
    await dialog.getByLabel('رقم الهاتف (اختياري)', { exact: true }).fill('01012345678');
    await dialog.getByLabel('اسم ولي الأمر').fill('أحمد محمود');
    await dialog.getByRole('button', { name: 'حفظ البيانات' }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('link', { name: /مريم أحمد/ }).click();
    await page.getByRole('tab', { name: 'التسجيل والاشتراكات' }).click();
    await page.getByRole('button', { name: 'تسجيل جديد' }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('المادة', { exact: true }).fill('الرياضيات');
    await dialog.getByRole('button', { name: 'حفظ البيانات' }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('button', { name: 'اشتراك جديد' }).click();
    dialog = page.getByRole('dialog');
    await dialog
        .getByLabel('تسجيل الطالب', { exact: true })
        .selectOption({ label: 'مريم أحمد · الرياضيات · فردي' });
    const now = DateTime.now().setZone('Asia/Riyadh');
    await dialog.getByLabel('بداية الاشتراك').fill(now.startOf('month').toISODate()!);
    await dialog.getByLabel('نهاية الاشتراك').fill(now.endOf('month').toISODate()!);
    await dialog.getByLabel(/السعر/).fill('800');
    await dialog.getByRole('button', { name: 'حفظ البيانات' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('٨ حصة')).toBeVisible();
    await page.locator('.account-toggle').click();
    await page.getByRole('link', { name: 'الجدول السابق', exact: true }).click();
    await page.getByRole('button', { name: 'إضافة حصة', exact: true }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('عنوان الحصة').fill('الدرس الأول');
    await dialog
        .getByLabel('تسجيل الطالب للحصة الفردية')
        .selectOption({ label: 'مريم أحمد · الرياضيات' });
    await dialog.getByLabel('المادة', { exact: true }).fill('الرياضيات');
    await dialog
        .getByLabel('موعد البداية')
        .fill(now.set({ hour: 14, minute: 0 }).toFormat("yyyy-MM-dd'T'HH:mm"));
    await dialog
        .getByLabel('موعد النهاية')
        .fill(now.set({ hour: 15, minute: 0 }).toFormat("yyyy-MM-dd'T'HH:mm"));
    await dialog.getByRole('button', { name: 'حفظ البيانات' }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('link', { name: /الدرس الأول/ }).click();
    await page.getByRole('button', { name: 'إكمال الحصة', exact: true }).click();
    await expect(page.getByRole('button', { name: 'حفظ', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'حفظ', exact: true }).click();
    await expect(page.getByText(/الرصيد: ٧/)).toBeVisible();
    await page.locator('.account-toggle').click();
    await page.getByRole('link', { name: 'المدفوعات والفواتير', exact: true }).click();
    await page.getByRole('button', { name: 'تسجيل دفعة', exact: true }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('الطالب', { exact: true }).selectOption({ label: 'مريم أحمد' });
    await expect(dialog.getByLabel('الفاتورة', { exact: true }).locator('option')).toHaveCount(2);
    await dialog.getByLabel('الفاتورة', { exact: true }).selectOption({ index: 1 });
    await dialog.getByLabel(/المبلغ \(/).fill('300');
    await dialog.getByRole('button', { name: 'تأكيد استلام الدفعة' }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('tab', { name: 'الفواتير', exact: true }).click();
    await expect(page.getByRole('table').getByText('سداد جزئي', { exact: true })).toBeVisible();
    const subscriptionData = (await (await page.request.get('/api/subscriptions')).json()).data;
    expect(subscriptionData[0].remainingCredits).toBe(7);
    expect(subscriptionData[0].outstandingAmount).toBe(50000);
    await page.reload();
    await expect(
        page.getByRole('heading', { name: 'المدفوعات والفواتير', exact: true }),
    ).toBeVisible();
    for (
        const route of [
            '/groups',
            '/subscriptions',
            '/makeup-lessons',
            '/credit-transactions',
            '/reports',
            '/notifications',
            '/settings',
        ]
    )
    {
        await page.goto(route);
        await expect(page.locator('main h1')).toBeVisible();
        await expect(page.locator('main .loading')).toHaveCount(0);
        await expect(page.getByText('تعذر تحميل البيانات')).toHaveCount(0);
    }
    await page.getByRole('button', { name: 'تعديل الإعدادات' }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('التنبيه عند رصيد حصص أقل من أو يساوي', { exact: true }).fill('2');
    await dialog.getByRole('button', { name: 'حفظ البيانات' }).click();
    await expect(dialog).toBeHidden();
    expect((await (await page.request.get('/api/settings')).json()).data.lowCreditThreshold).toBe(2);
    await page.goto('/reports');
    await expect(page.locator('main .loading')).toHaveCount(0);
    const downloadEvent = page.waitForEvent('download');
    await page.getByRole('button', { name: 'تحميل التقرير' }).click();
    const download = await downloadEvent;
    expect(download.suggestedFilename()).toContain('payments');
    await download.saveAs('test-results/payments-export.csv');
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'تحب تبدأ بإيه؟', exact: true })).toBeVisible();
    await page.screenshot({ path: 'test-results/dashboard-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: 'test-results/dashboard-mobile.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
        true,
    );
    await page.locator('.account-toggle').click();
    await page.getByRole('link', { name: 'الطلاب', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'الطلاب', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /مريم أحمد/ })).toBeVisible();
    expect(errors).toEqual([]);
});
