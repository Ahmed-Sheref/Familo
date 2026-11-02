import { createModel } from './create-model.js';
import { ownershipFields, reference } from './model-fields.js';

export const AttendanceCorrection = createModel('AttendanceCorrection',
{
    ...ownershipFields,
    attendance: reference('Attendance'),
    before: { type: String, required: true },
    after: { type: String, required: true },
    reason: { type: String, required: true },
    expectedVersion: Number,
    idempotencyKey: { type: String, required: true },
}, [[{ owner: 1, idempotencyKey: 1 }, { unique: true }]]);
