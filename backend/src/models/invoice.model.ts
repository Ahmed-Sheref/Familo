import { createModel } from './create-model.js';
import { moneyField, ownershipFields, reference } from './model-fields.js';

export const Invoice = createModel(
    'Invoice',
    {
        ...ownershipFields,
        student: reference('Student'),
        subscription: reference('Subscription'),
        invoiceDate: { type: Date, default: Date.now },
        dueDate: { type: Date, required: true },
        originalAmount: moneyField,
        discount: { ...moneyField, default: 0 },
        finalAmount: moneyField,
        paidAmount: { ...moneyField, default: 0 },
        outstandingAmount: moneyField,
        status: { type: String, enum: ['unpaid', 'partial', 'paid', 'void'], default: 'unpaid' },
        collectionPaused: { type: Boolean, default: false },
    },
    [[{ owner: 1, subscription: 1 }, { unique: true }], [{ owner: 1, status: 1, dueDate: 1 }]],
);
