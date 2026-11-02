import { createModel } from './create-model.js';
import { ownershipFields, reference } from './model-fields.js';

export const CreditTransaction = createModel(
    'CreditTransaction',
    {
        ...ownershipFields,
        student: reference('Student'),
        enrollment: reference('Enrollment'),
        subscription: reference('Subscription'),
        type:
        {
            type: String,
            enum: ['initial', 'deduction', 'addition', 'manual_deduction', 'reversal', 'adjustment'],
            required: true,
        },
        credits: { type: Number, required: true, validate: Number.isInteger },
        session: reference('Session', false),
        attendance: reference('Attendance', false),
        reversalOf: reference('CreditTransaction', false),
        description: { type: String, required: true },
        createdBy: reference('User'),
        idempotencyKey: { type: String, required: true, immutable: true },
    },
    [
        [{ owner: 1, idempotencyKey: 1 }, { unique: true }],
        [{ owner: 1, subscription: 1, createdAt: 1 }],
    ],
);
