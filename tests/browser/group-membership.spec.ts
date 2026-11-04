import { expect, test } from './fixtures';

for (const language of ['ar', 'en'] as const)
{
    test(`group creation connects membership, scheduling, attendance and collection in ${language}`, async ({ page }) =>
    {
        test.setTimeout(120000);
        await page.setViewportSize({ width: 390, height: 844 });
        const errors: string[] = [];
        page.on('pageerror', error => errors.push(error.message));
        const text = (ar: string, en: string) => language === 'ar' ? ar : en;
        const headers = { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' };
        await page.goto('/login');
        expect(
            (await page.request.post('/api/auth/register',
            {
                headers,
                data:
                {
                    name: 'Group Teacher',
                    email: `group-flow-${language}@example.test`,
                    password: 'group-flow-password-123',
                },
            })).status(),
        ).toBe(201);
        const existing =
            (await (await page.request.post('/api/students', { headers, data: { fullName: 'عمر' } })).json())
                .data;
        await page.goto('/groups');
        if (language === 'en')
        {
            await page.getByRole('button', { name: 'English', exact: true }).click();
        }
        await page.getByRole('button', { name: text('مجموعة جديدة', 'New group'), exact: true }).click();
        let dialog = page.getByRole('dialog');
        await dialog.getByLabel(text('اسم المجموعة', 'Group name'), { exact: true }).fill('مجموعة الرياضيات');
        await dialog.getByLabel(text('المادة', 'Subject'), { exact: true }).fill('رياضيات');
        await expect(
            dialog.getByRole('region', { name: text('طلاب المجموعة', 'Group students'), exact: true }),
        ).toBeVisible();
        await dialog.getByRole('checkbox', { name: 'عمر', exact: true }).check();
        await dialog.getByLabel(text('أسماء طلاب جدد، كل اسم في سطر', 'New student names, one per line'),
        {
            exact: true,
        }).fill('ليلى');
        await dialog.getByLabel(text('الحد الأقصى للطلاب (اختياري)', 'Maximum students (optional)'),
        {
            exact: true,
        }).fill('3');
        await page.screenshot({ path: `test-results/group-create-members-${language}.png`, fullPage: true });
        // Simulate a committed save whose response was lost. Retrying must not create another group or student.
        let interrupted = false;
        await page.route('**/api/groups', async route =>
        {
            if (route.request().method() !== 'POST' || interrupted)
            {
                return route.continue();
            }
            const response = await route.fetch();
            expect(response.status()).toBe(201);
            interrupted = true;
            await route.abort('failed');
        });
        const save = dialog.getByRole('button', { name: text('حفظ البيانات', 'Save details'), exact: true });
        await save.click();
        await expect(save).toBeEnabled();
        expect(interrupted).toBe(true);
        await save.click();
        await expect(dialog).toBeHidden();
        await expect(page).toHaveURL(/\/groups\/[a-f\d]{24}$/);
        const groupId = new URL(page.url()).pathname.split('/').pop()!;
        expect((await (await page.request.get('/api/groups')).json()).meta.total).toBe(1);
        expect((await (await page.request.get('/api/students')).json()).meta.total).toBe(2);
        await expect(page.locator('.data-table tbody tr')).toHaveCount(2);
        await page.reload();
        await expect(page.locator('.data-table tbody tr')).toHaveCount(2);
        const third =
            (await (await page.request.post('/api/students', { headers, data: { fullName: 'آدم' } })).json())
                .data;
        await page.reload();
        await page.getByRole('button', { name: text('إضافة طالب', 'Add student'), exact: true }).click();
        dialog = page.getByRole('dialog');
        await expect(dialog.getByRole('checkbox')).toHaveCount(1);
        await expect(dialog.getByRole('checkbox', { name: 'عمر', exact: true })).toHaveCount(0);
        await dialog.getByRole('checkbox', { name: 'آدم', exact: true }).check();
        await dialog.getByRole('button', { name: text('إضافة الطالب', 'Add student'), exact: true }).click();
        await expect(dialog).toBeHidden();
        await expect(page.locator('.data-table tbody tr')).toHaveCount(3);
        const memberships =
            (await (await page.request.get(`/api/enrollments?group=${groupId}&status=active`)).json()).data;
        expect(memberships.map((member: any) => member.student._id)).toEqual(
            expect.arrayContaining([existing._id, third._id]),
        );
        for (const resource of ['sessions', 'subscriptions', 'invoices'])
        {
            expect((await (await page.request.get(`/api/${resource}`)).json()).meta.total).toBe(0);
        }
        for (let lesson = 0; lesson < 2; lesson++)
        {
            await page.goto(`/groups/${groupId}`);
            await page.getByRole('link',
            {
                name: text('حجز حصة للمجموعة', 'Book a group lesson'),
                exact: true,
            }).click();
            dialog = page.getByRole('dialog');
            await expect(dialog.getByLabel(text('الحصة لمين؟', 'Who is this lesson for?'), { exact: true }))
                .toHaveValue(`group:${groupId}`);
            await expect(dialog.getByLabel(text('المادة', 'Subject'), { exact: true })).toHaveValue(
                'رياضيات',
            );
            if (!lesson)
            {
                await dialog.getByLabel(text('الدفع بعد كام حصة؟', 'Payment after how many lessons?'),
                {
                    exact: true,
                }).fill('2');
                await dialog.getByLabel(text('مبلغ الدورة بالريال', 'Amount per cycle (SAR)'),
                {
                    exact: true,
                }).fill('150');
            }
            else
            {
                await dialog.getByRole('button', { name: text('فتح التقويم', 'Open calendar'), exact: true })
                    .click();
                await dialog.getByLabel(text('الساعة', 'Hour'), { exact: true }).selectOption('6');
                await dialog.getByRole('button', { name: text('تم الاختيار', 'Done'), exact: true }).click();
            }
            await dialog.getByRole('button', { name: text('حفظ الموعد', 'Save lesson time'), exact: true })
                .click();
            await expect(dialog).toBeHidden();
            expect((await (await page.request.get('/api/invoices')).json()).meta.total).toBe(0);
            await page.getByRole('button', { name: text('تسجيل الحضور', 'Record attendance'), exact: true })
                .click();
            dialog = page.getByRole('dialog');
            await dialog.getByRole('button', { name: new RegExp(text('الكل حاضر', 'Everyone is present')) })
                .click();
            await dialog.getByRole('button',
            {
                name: text('تأكيد الحضور وحساب الحصة', 'Confirm attendance and count lesson'),
                exact: true,
            }).click();
            await expect(dialog).toBeHidden();
            await page.getByRole('button', { name: text('تمام، شكرًا', 'Done, thank you'), exact: true })
                .click();
            await page.goto(`/groups/${groupId}`);
            await expect(page.locator('.cycle-progress')).toHaveCount(3);
            await expect(page.locator('.cycle-progress strong').first()).toHaveText(
                text(
                    lesson ? 'متبقي ٠ من ٢ حصص' : 'متبقي ١ من ٢ حصص',
                    `${1 - lesson} of 2 lessons remaining`,
                ),
            );
        }
        const invoices = (await (await page.request.get('/api/invoices')).json()).data;
        expect(invoices).toHaveLength(3);
        expect(invoices.every((invoice: any) => invoice.outstandingAmount === 15000)).toBe(true);
        await page.goto('/collection');
        await page.getByRole('button', { name: /عمر/ }).click();
        await page.getByRole('button', { name: text('تسجيل دفعة', 'Record payment'), exact: true }).click();
        const receipt = page.locator('.inline-collection-payment');
        await receipt.getByLabel(text('المبلغ المستلم', 'Amount received'), { exact: true }).fill('50');
        await receipt.getByRole('button',
        {
            name: text('تأكيد استلام الدفعة', 'Confirm payment received'),
            exact: true,
        }).click();
        await expect(receipt).toBeHidden();
        const updated = (await (await page.request.get(`/api/invoices?student=${existing._id}`)).json()).data;
        expect(updated[0].outstandingAmount).toBe(10000);
        expect((await (await page.request.get('/api/students')).json()).meta.total).toBe(3);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        expect(errors).toEqual([]);
    });
}
