import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures';

async function expectContained(parent: Locator, child: Locator)
{
    const outer = (await parent.boundingBox())!;
    const inner = (await child.boundingBox())!;
    expect(inner.x).toBeGreaterThanOrEqual(outer.x);
    expect(inner.y).toBeGreaterThanOrEqual(outer.y);
    expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width + 1);
    expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height + 1);
}
async function openPicker(picker: Locator)
{
    if (await picker.getAttribute('open') === null)
    {
        await picker.locator('summary').click();
    }
}

for (const language of ['ar', 'en'] as const)
{
    test(`mobile navigation and existing student selection stay usable in ${language}`, async ({ page }) =>
    {
        test.setTimeout(120000);
        const errors: string[] = [];
        page.on('pageerror', error => errors.push(error.message));
        const headers = { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' };
        await page.goto('/login');
        expect(
            (await page.request.post('/api/auth/register',
            {
                headers,
                data:
                {
                    name: 'Mobile Teacher',
                    email: `student-picker-${language}@example.test`,
                    password: 'student-picker-password-123',
                },
            })).status(),
        ).toBe(201);
        const names = [
            'طالب باسمه الكامل الطويل للتأكد من وضوح الاختيار على الهاتف',
            'Alexandra with a very long student name for mobile screens',
        ];
        const students: string[] = [];
        for (let index = 0; index < names.length; index++)
        {
            const response = await page.request.post('/api/students',
            {
                headers,
                data: { fullName: names[index], phone: `050123456${index}` },
            });
            expect(response.status()).toBe(201);
            students.push((await response.json()).data._id);
        }
        await page.goto('/');
        if (language === 'en')
        {
            await page.getByRole('button', { name: 'English', exact: true }).click();
        }
        const labels = language === 'ar'
            ? ['الرئيسية', 'جدول الحصص', 'الطلاب', 'المجموعات']
            : ['Home', 'Lesson schedule', 'Students', 'Groups'];
        const closeLabel = language === 'ar' ? 'إغلاق' : 'Close';
        const searchLabel = language === 'ar' ? 'ابحث في الطلاب المسجلين' : 'Search existing students';
        for (const width of [320, 390, 480, 768, 1024, 1440])
        {
            await page.setViewportSize({ width, height: 844 });
            await page.goto('/');
            const navigation = page.locator('.notebook-navigation');
            await expect(navigation.getByRole('link')).toHaveText(labels);
            if (width === 1440 && language === 'ar')
            {
                await page.screenshot({ path: 'test-results/familo-home-desktop.png', fullPage: true });
            }
            for (const link of await navigation.getByRole('link').all())
            {
                await expectContained(link, link.locator('svg'));
                await expectContained(link, link.locator('.nav-label'));
                expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
                const typography = await link.locator('.nav-label').evaluate(label => (
                    { padding: getComputedStyle(label).padding, height: label.getBoundingClientRect().height }
                ));
                expect(typography.padding).toBe('0px');
                if (width < 701)
                {
                    expect(typography.height).toBeLessThanOrEqual(36);
                }
            }
            await navigation.getByRole('link', { name: labels[2], exact: true }).click();
            await expect(page).toHaveURL(/\/students$/);
            await expect(navigation.locator('[aria-current="page"]')).toHaveText(labels[2]);
            await navigation.getByRole('link', { name: labels[3], exact: true }).click();
            await expect(page).toHaveURL(/\/groups$/);
            await expect(page.locator('main h1')).toHaveText(labels[3]);
            await expect(page.locator('main .loading')).toHaveCount(0);
            await page.locator('.account-toggle').click();
            const tools = page.locator('#teacher-tools');
            await expect(tools).toBeVisible();
            await tools.getByRole('link').first().focus();
            await page.keyboard.press('Escape');
            await expect(tools).toBeHidden();
            const accountToggle = page.getByRole('button',
            {
                name: language === 'ar' ? 'أدوات الحساب' : 'Account tools',
                exact: true,
            });
            await expect(accountToggle).toBeFocused();
            await accountToggle.click();
            const menuBounds = (await tools.boundingBox())!;
            expect(menuBounds.x).toBeGreaterThanOrEqual(0);
            expect(menuBounds.x + menuBounds.width).toBeLessThanOrEqual(width);
            await tools.getByRole('link',
            {
                name: language === 'ar' ? 'سجل الحصص' : 'Lesson register',
                exact: true,
            }).click();
            await expect(tools).toBeHidden();
            await page.locator('.book-page-heading .book-main-action').click();
            const dialog = page.getByRole('dialog');
            const picker = dialog.locator('.existing-students');
            await openPicker(picker);
            const search = picker.getByRole('searchbox', { name: searchLabel, exact: true });
            const field = picker.locator('.search-field');
            await expect(search).toHaveAttribute(
                'placeholder',
                language === 'ar'
                    ? 'اسم الطالب أو رقم الهاتف'
                    : 'Student name or phone number',
            );
            await expect(picker.getByRole('checkbox')).toHaveCount(2);
            await expectContained(picker, field);
            await expectContained(field, search);
            await expectContained(field, field.locator('svg'));
            if (width < 701)
            {
                expect(await search.evaluate(input => parseFloat(getComputedStyle(input).fontSize)))
                    .toBeGreaterThanOrEqual(16);
            }
            for (const row of await picker.locator('.existing-students-list label').all())
            {
                await expectContained(picker, row);
                await expectContained(row, row.getByRole('checkbox'));
                await expectContained(row, row.locator('span'));
            }
            await search.fill('0501234561');
            await expect(picker.getByRole('checkbox')).toHaveCount(1);
            await expect(picker.locator('.existing-students-list')).toContainText(names[1]);
            await search.fill('no-matching-student');
            await expect(picker.getByRole('status')).toHaveText(
                language === 'ar' ? 'لا توجد نتائج' : 'No results found',
            );
            await search.fill('');
            await picker.getByRole('checkbox').first().check();
            await picker.getByRole('checkbox').last().check();
            await expect(picker.locator('input:checked')).toHaveCount(2);
            await dialog.getByRole('button',
            {
                name: language === 'ar' ? 'طالب فردي' : 'Individual student',
                exact: true,
            }).click();
            await expect(picker.locator('input:checked')).toHaveCount(0);
            await openPicker(picker);
            await picker.getByRole('checkbox').first().check();
            await picker.getByRole('checkbox').last().check();
            await expect(picker.locator('input:checked')).toHaveCount(1);
            await expect(picker.getByRole('checkbox').first()).not.toBeChecked();
            expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
            if (width === 390)
            {
                await page.screenshot(
                    { path: `test-results/mobile-student-picker-${language}.png`, fullPage: true },
                );
            }
            await dialog.getByRole('button', { name: closeLabel, exact: true }).click();
        }

        // Save both kinds through the actual mobile UI; selecting existing students must not duplicate profiles.
        await page.setViewportSize({ width: 390, height: 844 });
        for (const kind of ['group', 'individual'])
        {
            await page.goto('/notebooks');
            await page.locator('.book-page-heading .book-main-action').click();
            const dialog = page.getByRole('dialog');
            if (kind === 'individual')
            {
                await dialog.getByRole('button',
                {
                    name: language === 'ar' ? 'طالب فردي' : 'Individual student',
                    exact: true,
                }).click();
            }
            const picker = dialog.locator('.existing-students');
            await openPicker(picker);
            await picker.getByRole('checkbox').first().check();
            if (kind === 'group')
            {
                await dialog.getByLabel(language === 'ar' ? 'اسم المجموعة' : 'Group name', { exact: true })
                    .fill('Mobile study group');
            }
            await dialog.getByLabel(language === 'ar' ? 'مبلغ الدورة بالريال' : 'Amount per cycle (SAR)',
            {
                exact: true,
            }).fill('150');
            const saved = page.waitForResponse(response =>
                response.url().endsWith('/api/notebooks') && response.request().method() === 'POST'
            );
            await dialog.getByRole('button',
            {
                name: language === 'ar' ? 'عرض الحصص' : 'View lessons',
                exact: true,
            }).click();
            expect((await saved).status()).toBe(201);
            await expect(dialog).toBeHidden();
            await expect(page).toHaveURL(new RegExp(`/notebooks/${kind}/`));
            const book = (await (await page.request.get(`/api${new URL(page.url()).pathname}`)).json()).data;
            expect(book.members).toHaveLength(1);
            expect(students).toContain(book.members[0].student._id);
        }
        expect((await (await page.request.get('/api/students')).json()).meta.total).toBe(2);
        expect(errors).toEqual([]);
    });
}
