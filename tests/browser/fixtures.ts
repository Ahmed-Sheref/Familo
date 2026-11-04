import { expect, type Page, test as base } from '@playwright/test';

export const test = base.extend<{ isolatedLimits: void; }>(
    {
        isolatedLimits: [async ({ request }, use) =>
        {
            const response = await request.post('/__test__/reset-rate-limits');
            expect(response.status()).toBe(204);
            await use();
        }, { auto: true }],
    },
);
export { expect };

/** Mobile weeks show the selected day; desktop weeks show all seven columns. */
export async function selectWeekday(page: Page, weekday: number)
{
    await expect(page.locator('.week-agenda')).toBeVisible();
    if (await page.locator('.week-day-strip').isVisible())
    {
        await page.getByTestId(`week-select-${weekday}`).click();
    }
}
