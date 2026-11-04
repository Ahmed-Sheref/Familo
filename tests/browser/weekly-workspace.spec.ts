import { DateTime } from 'luxon';
import { expect, selectWeekday, test } from './fixtures';

test('teacher arranges three different times inline, sees conflicts across repeat weeks, and edits a saved series', async ({ page }) =>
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
                name: 'مدرس الأسبوع',
                email: 'inline-week@example.test',
                password: 'inline-week-password-123',
            },
        })).status(),
    ).toBe(201);
    const createBook = async (name: string) =>
    {
        const response = await page.request.post('/api/notebooks',
        {
            headers,
            data:
            {
                kind: 'group',
                name,
                students: [{ fullName: `طالب ${name}` }],
                rules: { mode: 'lessons', quota: 4, price: 40000 },
                requestKey: crypto.randomUUID(),
            },
        });
        expect(response.status()).toBe(201);
        return (await response.json()).data._id;
    };
    const firstBook = await createBook('مجموعة أ');
    const nextBook = await createBook('مجموعة ب');
    const today = DateTime.now().setZone('Asia/Riyadh');
    const first = today.minus({ days: (today.weekday + 1) % 7 });
    const seed = async (startsOn: string, book: string, slots: { weekday: number; time: string; }[]) =>
    {
        expect(
            (await page.request.post('/api/weekly-planner',
            {
                headers,
                data:
                {
                    startsOn,
                    weeks: 1,
                    slots: slots.map(slot => ({ ...slot, book, kind: 'group', duration: 60 })),
                    requestKey: crypto.randomUUID(),
                },
            })).status(),
        ).toBe(201);
    };
    await seed(first.toISODate()!, firstBook, [{ weekday: 0, time: '16:00' }, { weekday: 2, time: '16:00' }]);
    await seed(first.plus({ weeks: 1 }).toISODate()!, firstBook, [{ weekday: 0, time: '17:00' }]);
    await page.goto('/schedule');
    await page.getByRole('button', { name: 'تعديل الجدول الأسبوعي', exact: true }).click();
    await expect(page.locator('.week-day')).toHaveCount(7);
    await expect(page.locator('.week-day-strip button')).toHaveCount(7);
    await expect(page.locator('.week-day:visible')).toHaveCount(1);
    await selectWeekday(page, 0);
    await page.getByRole('button', { name: 'إضافة موعد يوم السبت', exact: true }).click();
    let form = page.getByRole('form', { name: 'إضافة مواعيد للأسبوع', exact: true });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('week-day-0').locator('.week-entry.is-scheduled')).toHaveCount(1);
    await form.getByLabel('الحصة لمين؟', { exact: true }).selectOption(nextBook);
    await expect(form.getByRole('alert')).toContainText('مجموعة أ');
    await expect(form.getByRole('button', { name: /^تأكيد الحجز/ })).toBeDisabled();
    const saturday = form.getByRole('region', { name: 'موعد يوم السبت', exact: true });
    await saturday.getByText('المواعيد الموجودة', { exact: true }).click();
    await expect(saturday.locator('.week-reserved')).toContainText('مجموعة أ');
    await saturday.getByLabel('الساعة', { exact: true }).selectOption('5');
    await form.getByRole('checkbox', { name: 'الاثنين', exact: true }).check();
    await form.getByRole('checkbox', { name: 'الأربعاء', exact: true }).check();
    await form.getByRole('checkbox', { name: 'وقت مختلف لكل يوم', exact: true }).check();
    await form.getByRole('region', { name: 'موعد يوم الاثنين', exact: true }).getByLabel('الساعة',
    {
        exact: true,
    }).selectOption('6');
    await form.getByRole('region', { name: 'موعد يوم الأربعاء', exact: true }).getByLabel('الساعة',
    {
        exact: true,
    }).selectOption('7');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: 'test-results/familo-inline-week-add-mobile.png', fullPage: true });
    await form.getByLabel('عدد أسابيع الجدول', { exact: true }).selectOption('2');
    await expect(form.getByRole('alert')).toContainText('مجموعة أ');
    await expect(form.getByRole('button', { name: /^تأكيد الحجز/ })).toBeDisabled();
    expect((await (await page.request.get('/api/sessions')).json()).meta.total).toBe(3);
    await form.getByRole('region', { name: 'موعد يوم السبت', exact: true }).getByLabel('الساعة',
    {
        exact: true,
    }).selectOption('6');
    const saving = page.waitForResponse(response =>
        response.url().endsWith('/api/weekly-planner') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /^تأكيد الحجز/ }).click();
    expect((await saving).status()).toBe(201);
    expect((await (await saving).json()).data).toHaveLength(6);
    await expect(page.locator('.week-entry.is-draft')).toHaveCount(0);
    await expect(page.locator('.week-entry.is-scheduled')).toHaveCount(5);
    await expect(page.locator('.week-entry.is-scheduled:visible')).toHaveCount(2);
    await page.getByTestId('week-day-0').locator('.week-entry.is-scheduled').filter({ hasText: 'مجموعة ب' })
        .locator('.week-saved-main').click();
    form = page.getByRole('form', { name: 'تعديل الموعد داخل الأسبوع', exact: true });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await form.getByLabel('الدقيقة', { exact: true }).selectOption('30');
    await form.getByLabel('تطبيق التعديل على', { exact: true }).selectOption('following');
    await form.getByRole('button', { name: 'حفظ التعديل', exact: true }).click();
    await expect(form).toBeHidden();
    const saved = (await (await page.request.get('/api/sessions?limit=100')).json()).data;
    const edited = saved.filter((lesson: any) =>
        lesson.group?._id === nextBook
        && DateTime.fromISO(lesson.startsAt).setZone('Asia/Riyadh').weekday === 6
    );
    expect(edited).toHaveLength(2);
    expect(
        edited.map((lesson: any) =>
            DateTime.fromISO(lesson.startsAt).setZone('Asia/Riyadh').toFormat('HH:mm')
        ),
    ).toEqual(['18:30', '18:30']);
    // Moving just one lesson must leave the next week's recurrence untouched.
    await selectWeekday(page, 2);
    await page.getByTestId('week-day-2').getByRole('button', { name: 'تعديل موعد مجموعة ب', exact: true })
        .click();
    form = page.getByRole('form', { name: 'تعديل الموعد داخل الأسبوع', exact: true });
    await form.getByRole('radio', { name: 'الثلاثاء', exact: true }).check();
    await form.getByRole('button', { name: 'حفظ التعديل', exact: true }).click();
    await expect(form).toBeHidden();
    await expect(page.getByTestId('week-day-2').locator('.week-entry').filter({ hasText: 'مجموعة ب' }))
        .toHaveCount(0);
    await expect(page.getByTestId('week-day-3').locator('.week-entry').filter({ hasText: 'مجموعة ب' }))
        .toHaveCount(1);
    const moved = (await (await page.request.get('/api/sessions?limit=100')).json()).data.filter((
        lesson: any,
    ) => lesson.group?._id === nextBook);
    expect(
        moved.filter((lesson: any) => DateTime.fromISO(lesson.startsAt).setZone('Asia/Riyadh').weekday === 1),
    ).toHaveLength(1);
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.setViewportSize({ width: 320, height: 700 });
    await expect(page.getByRole('region', { name: 'Week appointments', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: 'test-results/familo-inline-week-mobile-en.png', fullPage: true });
    await selectWeekday(page, 0);
    await page.getByRole('button', { name: 'Add a lesson on Saturday', exact: true }).click();
    const compactForm = page.locator('.week-booking-form');
    await compactForm.getByLabel('Who is this lesson for?', { exact: true }).selectOption(nextBook);
    for (const checkbox of await compactForm.getByRole('checkbox').all())
    {
        const box = await checkbox.boundingBox();
        expect(box!.width).toBeGreaterThanOrEqual(13);
        const fits = await checkbox.evaluate(input =>
        {
            const box = input.getBoundingClientRect();
            const label = input.closest('label')!.getBoundingClientRect();
            return box.left >= label.left && box.right <= label.right;
        });
        expect(fits).toBe(true);
    }
    await compactForm.getByRole('checkbox', { name: 'Wednesday', exact: true }).check();
    await expect(compactForm.getByRole('status')).toContainText('Lessons: 2');
    await page.screenshot({ path: 'test-results/familo-week-form-en-320.png', fullPage: true });
    await page.getByRole('button', { name: 'Close lesson form', exact: true }).click();
    await page.setViewportSize({ width: 1440, height: 1050 });
    await expect(page.locator('.week-day-strip')).toBeHidden();
    await expect(page.locator('.week-day:visible')).toHaveCount(7);
    expect(
        await page.locator('.week-board').evaluate(element =>
            getComputedStyle(element).gridTemplateColumns.split(' ').length
        ),
    ).toBe(7);
    await page.screenshot({ path: 'test-results/familo-week-board-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 320, height: 700 });
    await page.getByRole('button', { name: 'Back to daily schedule', exact: true }).click();
    await page.getByRole('tab', { name: 'Weekly', exact: true }).click();
    await expect(page.locator('.week-agenda')).toBeVisible();
    await selectWeekday(page, 0);
    await page.getByTestId('week-day-0').locator('.week-entry.is-scheduled').first().locator(
        '.week-saved-main',
    ).click();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Record attendance', exact: true }))
        .toBeVisible();
    expect(errors).toEqual([]);
});

test('unsaved work is guarded and a lost save response can be retried without duplicate lessons', async ({ page }) =>
{
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login');
    const headers = { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' };
    expect(
        (await page.request.post('/api/auth/register',
        {
            headers,
            data:
            {
                name: 'مدرس إعادة المحاولة',
                email: 'retry-week@example.test',
                password: 'retry-week-password-123',
            },
        })).status(),
    ).toBe(201);
    const created = await page.request.post('/api/notebooks',
    {
        headers,
        data:
        {
            kind: 'group',
            name: 'مجموعة الحفظ',
            students: [{ fullName: 'عمر' }],
            rules: { mode: 'lessons', quota: 4, price: 40000 },
            requestKey: crypto.randomUUID(),
        },
    });
    expect(created.status()).toBe(201);
    const book = (await created.json()).data;
    await page.goto('/schedule');
    await page.getByRole('button', { name: 'تعديل الجدول الأسبوعي', exact: true }).click();
    await selectWeekday(page, 0);
    await page.getByRole('button', { name: 'إضافة موعد يوم السبت', exact: true }).click();
    const form = page.getByRole('form', { name: 'إضافة مواعيد للأسبوع', exact: true });
    await form.getByLabel('الحصة لمين؟', { exact: true }).selectOption(book._id);
    await page.getByRole('button', { name: 'العودة للجدول اليومي', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'فيه مواعيد لم تُحفظ', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'أكمل الترتيب', exact: true }).click();
    await expect(form).toBeVisible();
    let attempts = 0;
    await page.route('**/api/weekly-planner', async route =>
    {
        if (route.request().method() === 'POST' && attempts++ === 0)
        {
            const response = await route.fetch();
            expect(response.status()).toBe(201);
            await route.abort('failed');
        }
        else
        {
            await route.continue();
        }
    });
    await page.getByRole('button', { name: /^تأكيد الحجز/ }).click();
    await expect(form.getByRole('alert')).toContainText('تعذر الاتصال');
    expect((await (await page.request.get('/api/sessions')).json()).meta.total).toBe(1);
    await expect(form).toBeVisible();
    // Load the saved lesson while the failed booking form stays open.
    const refresh = page.waitForResponse(response =>
        response.url().includes('/api/sessions?') && response.request().method() === 'GET'
    );
    await form.getByLabel('عدد أسابيع الجدول', { exact: true }).selectOption('2');
    await refresh;
    await expect(page.locator('.week-entry.is-scheduled')).toHaveCount(1);
    await form.getByLabel('عدد أسابيع الجدول', { exact: true }).selectOption('1');
    await page.getByRole('button', { name: /^تأكيد الحجز/ }).click();
    await expect(form).toBeHidden();
    expect(attempts).toBe(2);
    expect((await (await page.request.get('/api/sessions')).json()).meta.total).toBe(1);
});
