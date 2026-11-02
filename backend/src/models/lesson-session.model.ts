import { Schema } from 'mongoose';
import { createModel } from './create-model.js';
import { ownershipFields, reference } from './model-fields.js';

export const Session = createModel(
    'Session',
    {
        ...ownershipFields,
        title: { type: String, required: true },
        type: { type: String, enum: ['individual', 'group'], required: true },
        student: reference('Student', false),
        group: reference('Group', false),
        enrollment: reference('Enrollment', false),
        subject: { type: String, required: true },
        subjects: { type: [String], default: undefined },
        startsAt: { type: Date, required: true },
        endsAt: { type: Date, required: true },
        status:
        {
            type: String,
            enum: ['scheduled', 'completed', 'cancelled', 'postponed'],
            default: 'scheduled',
        },
        notebook: { type: Boolean, default: false },
        replaces: reference('Session', false),
        requestKey: String,
        notebookPayload: String,
        attendanceReceipt: Schema.Types.Mixed,
        completionKey: String,
        scheduleBatch: String,
        scheduleBatchPayload: String,
        notes: String,
        trial: { type: Boolean, default: false },
        trialChargeable: { type: Boolean, default: false },
        recurrenceId: String,
        makeupOf: reference('Attendance', false),
        revision: { type: Number, default: 0 },
    },
    [
        [{ owner: 1, startsAt: 1, status: 1 }],
        [{ owner: 1, group: 1, startsAt: 1 }],
        [{ owner: 1, requestKey: 1 }, { unique: true, partialFilterExpression: { notebook: true } }],
        [
            { owner: 1, makeupOf: 1 },
            {
                unique: true,
                partialFilterExpression: { makeupOf: { $type: 'objectId' }, status: 'scheduled' },
            },
        ],
    ],
);
