import { DateTime } from 'luxon';
import { expect, test } from './fixtures';

test('ten attended lessons share one balance across six repeat weeks and lesson options stay inside their card', async ({ page }) =>
{
    await page.goto('/login');
    const headers = { Origin: 'http://localhost:5187', 'X-Requested-With': 'Daftar' };
    expect(
        (await page.request.post('/api/auth/register',
        {
            headers,
            data:
            {
                name: 'مدرس الرصيد',
                email: 'continuous-balance@example.test',
                password: 'continuous-balance-123',
            },
        })).status(),
    ).toBe(201);
    const created = await page.request.post('/api/notebooks',
    {
        headers,
        data:
        {
            kind: 'group',
            name: 'عشر حصص عبر الأسابيع',
            students: [{ fullName: 'طالب الرصيد' }],
            rules: { mode: 'lessons', quota: 10, price: 100000 },
            requestKey: crypto.randomUUID(),
        },
    });
    expect(created.status()).toBe(201);
    const book = (await created.json()).data;
    const now = DateTime.now().setZone('Asia/Riyadh');
    const start = now.minus({ days: (now.weekday + 1) % 7 }).toISODate()!;
    const booked = await page.request.post('/api/weekly-planner',
    {
        headers,
        data:
        {
            startsOn: start,
            weeks: 6,
            requestKey: crypto.randomUUID(),
            slots: [0, 2].map(weekday => (
                { weekday, kind: 'group', book: book._id, time: '16:00', duration: 60 }
            )),
        },
    });
    expect(booked.status()).toBe(201);
    const lessons = (await booked.json()).data.sort((a: any, b: any) => a.startsAt.localeCompare(b.startsAt));
    expect(lessons).toHaveLength(12);
    const readBook = async () =>
        (await (await page.request.get(`/api/notebooks/group/${book._id}`)).json()).data;
    let member = (await readBook()).members[0];
    expect(member.cycle).toBeFalsy();
    expect((await (await page.request.get('/api/invoices')).json()).data).toHaveLength(0);
    let cycleId: string | undefined;
    for (let index = 0; index < 9; index++)
    {
        const lesson = lessons[index];
        const recorded = await page.request.post(`/api/notebooks/group/${book._id}/lessons`,
        {
            headers,
            data:
            {
                scheduleId: lesson._id,
                startsAt: lesson.startsAt,
                status: 'completed',
                rows: [{ enrollment: member._id, status: 'present' }],
                requestKey: crypto.randomUUID(),
            },
        });
        expect(recorded.status()).toBe(201);
        const receipt = (await recorded.json()).data.attendanceReceipt.students[0];
        expect(receipt.remaining).toBe(9 - index);
        member = (await readBook()).members[0];
        cycleId ??= member.cycle._id;
        expect(member.cycle._id).toBe(cycleId);
        expect(member.cycle.consumedCredits).toBe(index + 1);
        expect(member.outstanding).toBe(0);
    }
    await page.goto(`/groups/${book._id}`);
    await expect(page.locator('.cycle-progress strong')).toHaveText('متبقي ١ من ١٠ حصص');
    const last = lessons[11];
    const day = DateTime.fromISO(last.startsAt).setZone('Asia/Riyadh').toISODate();
    await page.goto(`/schedule?day=${day}`);
    for (const language of ['ar', 'en'])
    {
        if (language === 'en')
        {
            await page.getByRole('button', { name: 'English', exact: true }).click();
        }
        for (const width of [320, 390, 768, 1440])
        {
            await page.setViewportSize({ width, height: 900 });
            const card = page.locator('.schedule-card');
            const menu = card.locator('.schedule-actions-menu');
            await menu.locator('summary').click();
            const dropdown = menu.locator('.schedule-actions-dropdown');
            await expect(dropdown).toBeVisible();
            const outer = (await card.boundingBox())!;
            const inner = (await dropdown.boundingBox())!;
            expect(inner.x).toBeGreaterThanOrEqual(outer.x);
            expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width);
            expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
            await menu.locator('summary').click();
        }
    }
    await page.getByRole('button', { name: 'العربية', exact: true }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.schedule-actions-menu summary').click();
    await page.screenshot({ path: 'test-results/lesson-options-contained.png', fullPage: true });
    await page.getByRole('button', { name: 'تأجيل الحصة', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'رجوع', exact: true }).click();
    await page.getByRole('button', { name: 'تسجيل الحضور', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: /الكل حاضر/ }).click();
    await page.getByRole('button', { name: 'تأكيد الحضور وحساب الحصة', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    member = (await readBook()).members[0];
    expect(member.cycle._id).toBe(cycleId);
    expect(member.cycle.consumedCredits).toBe(10);
    expect(member.cycle.cycleClosed).toBe(true);
    expect(member.outstanding).toBe(100000);
    const invoices = (await (await page.request.get('/api/invoices')).json()).data;
    expect(invoices).toHaveLength(1);
    expect(invoices[0].finalAmount).toBe(100000);
});
