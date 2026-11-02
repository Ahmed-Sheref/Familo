import { createModel } from './create-model.js';
import { moneyField, ownershipFields } from './model-fields.js';

export const SubscriptionPlan = createModel('SubscriptionPlan',
{
    ...ownershipFields,
    name: { type: String, required: true },
    type: { type: String, enum: ['monthly', 'term'], required: true },
    price: moneyField,
    quota:
    {
        type: Number,
        default: null,
        min: 1,
        validate: { validator: (v: number | null) => v === null || Number.isInteger(v) },
    },
    durationDays: { type: Number, min: 1, default: 30 },
    active: { type: Boolean, default: true },
});
