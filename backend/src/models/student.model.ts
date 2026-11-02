import { createModel } from './create-model.js';
import { ownershipFields } from './model-fields.js';

export const Student = createModel(
    'Student',
    {
        ...ownershipFields,
        fullName: { type: String, required: true, trim: true },
        phone: { type: String, default: '' },
        guardianName: String,
        guardianPhone: String,
        email: String,
        address: String,
        notes: { type: String, default: '' },
        registrationDate: { type: Date, default: Date.now },
        status: { type: String, enum: ['active', 'inactive', 'archived'], default: 'active' },
    },
    [[{ owner: 1, fullName: 1 }], [{ owner: 1, phone: 1 }], [{ owner: 1, status: 1 }]],
);
