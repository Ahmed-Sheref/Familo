import { expect, test as base } from '@playwright/test';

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
