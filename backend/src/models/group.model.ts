import { Schema } from 'mongoose';
import { createModel } from './create-model.js';
import { ownershipFields } from './model-fields.js';

export const Group = createModel('Group',
{
    ...ownershipFields,
    name: { type: String, required: true },
    subject: { type: String, default: '' },
    subjects: { type: [String], default: undefined },
    description: String,
    capacity: { type: Number, min: 1, default: null },
    schedule: String,
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    revision: { type: Number, default: 0 },
    creationRequestKey: String,
    creationFingerprint: String,
    notebook: { type: Schema.Types.Mixed },
}, [
    [{ owner: 1, creationRequestKey: 1 },
    {
        unique: true,
        partialFilterExpression: { creationRequestKey: { $type: 'string' } },
    }],
]);
