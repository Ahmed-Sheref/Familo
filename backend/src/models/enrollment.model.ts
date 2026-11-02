import { Schema } from 'mongoose';
import { createModel } from './create-model.js';
import { ownershipFields, reference } from './model-fields.js';

export const Enrollment = createModel(
    'Enrollment',
    {
        ...ownershipFields,
        student: reference('Student'),
        group: reference('Group', false),
        subject: { type: String, required: true },
        subjects: { type: [String], default: undefined },
        status: { type: String, enum: ['active', 'inactive'], default: 'active' },
        revision: { type: Number, default: 0 },
        notebook: { type: Schema.Types.Mixed },
    },
    [
        [{ owner: 1, group: 1, status: 1 }],
        [{ owner: 1, student: 1 }],
        [
            { owner: 1, student: 1, group: 1, subject: 1 },
            { unique: true, partialFilterExpression: { status: 'active' } },
        ],
        [
            { owner: 1, student: 1, group: 1 },
            { unique: true, partialFilterExpression: { status: 'active', group: { $type: 'objectId' } } },
        ],
    ],
);
