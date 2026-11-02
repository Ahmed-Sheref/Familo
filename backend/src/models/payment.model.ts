import { createModel } from './create-model.js';
import { moneyField, ownershipFields, reference } from './model-fields.js';

export const Payment = createModel(
    'Payment',
    {
        ...ownershipFields,
        student: reference('Student'),
        paymentDate: { type: Date, required: true },
        amount: moneyField,
        method:
        {
            type: String,
            enum: ['cash', 'bank_transfer', 'instapay', 'wallet', 'other'],
            required: true,
        },
        reference: String,
        notes: String,
        reversedAt: Date,
        reversalReason: String,
        allocations: [{ _id: false, invoice: reference('Invoice'), amount: moneyField }],
        idempotencyKey: { type: String, required: true },
        createdBy: reference('User'),
    },
    [[{ owner: 1, paymentDate: -1 }], [{ owner: 1, idempotencyKey: 1 }, { unique: true }]],
);
