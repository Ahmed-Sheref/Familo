import { Router } from 'express';
import { adjustCredits } from '../services/lesson-credits.service.js';
import { createPayment, reversalInput, reversePayment } from '../services/payments.service.js';
import { createSubscription } from '../services/subscriptions.service.js';
import * as v from '../validators/request-schemas.js';

export const billingRouter = Router();

billingRouter.post('/payments/:id/reverse', async (req, res) =>
{
    res.json(
        {
            success: true,
            data: await reversePayment(req.user.id, v.id.parse(req.params.id), reversalInput.parse(req.body)),
        },
    );
});

billingRouter.post('/subscriptions', async (req, res) =>
{
    res
        .status(201)
        .json(
            {
                success: true,
                data: await createSubscription(req.user.id, v.subscriptionSchema.parse(req.body)),
            },
        );
});

billingRouter.post('/subscriptions/:id/renew', async (req, res) =>
{
    const input = v.subscriptionSchema.parse(
        { ...req.body, previousSubscription: v.id.parse(req.params.id) },
    );
    res.status(201).json({ success: true, data: await createSubscription(req.user.id, input) });
});

billingRouter.post('/credit-transactions', async (req, res) =>
{
    res
        .status(201)
        .json({ success: true, data: await adjustCredits(req.user.id, v.adjustmentSchema.parse(req.body)) });
});

billingRouter.post('/payments', async (req, res) =>
{
    res
        .status(201)
        .json({ success: true, data: await createPayment(req.user.id, v.paymentSchema.parse(req.body)) });
});
