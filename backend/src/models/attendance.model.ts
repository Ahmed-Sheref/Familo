import { createModel } from './create-model.js';
import { ownershipFields, reference } from './model-fields.js';

export const Attendance = createModel(
    'Attendance',
    {
        ...ownershipFields,
        session: reference('Session'),
        student: reference('Student'),
        enrollment: reference('Enrollment'),
        subscription: reference('Subscription', false),
        status:
        {
            type: String,
            enum: ['pending', 'present', 'absent', 'excused', 'late'],
            default: 'pending',
        },
        deduct: { type: Boolean, default: false },
        deductOverride: { type: Boolean, default: null },
        notes: String,
        version: { type: Number, default: 0 },
        overrideInsufficient: { type: Boolean, default: false },
    },
    [
        [{ owner: 1, session: 1, student: 1 }, { unique: true }],
        [{ owner: 1, student: 1, createdAt: -1 }],
    ],
);
