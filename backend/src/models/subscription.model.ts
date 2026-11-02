import { createModel } from './create-model.js';
import { moneyField, ownershipFields, reference } from './model-fields.js';

export const Subscription = createModel(
    'Subscription',
    {
        ...ownershipFields,
        student: reference('Student'),
        enrollment: reference('Enrollment'),
        plan: reference('SubscriptionPlan', false),
        type: { type: String, enum: ['monthly', 'term'], required: true },
        termName: String,
        startsAt: { type: Date, required: true },
        endsAt: { type: Date, required: true },
        price: moneyField,
        quota: { type: Number, default: null },
        status: { type: String, enum: ['active', 'cancelled'], default: 'active' },
        previousSubscription: reference('Subscription', false),
        postpaid: { type: Boolean, default: false },
        cycleClosed: { type: Boolean, default: false },
        revision: { type: Number, default: 0 },
    },
    [[{ owner: 1, status: 1, endsAt: 1 }], [{ owner: 1, enrollment: 1, startsAt: 1 }]],
);
