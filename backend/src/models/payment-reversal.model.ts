import { createModel } from './create-model.js';
import { ownershipFields, reference } from './model-fields.js';

export const PaymentReversal = createModel('PaymentReversal',
{
    ...ownershipFields,
    payment: reference('Payment'),
    student: reference('Student'),
    reason: { type: String, required: true },
    idempotencyKey: { type: String, required: true },
}, [[{ owner: 1, payment: 1 }, { unique: true }], [{ owner: 1, idempotencyKey: 1 }, { unique: true }]]);
