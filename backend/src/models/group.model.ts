import { Schema } from 'mongoose';
import { createModel } from './create-model.js';
import { ownershipFields } from './model-fields.js';

export const Group = createModel('Group',
{
    ...ownershipFields,
    name: { type: String, required: true },
    subject: { type: String, required: true },
    subjects: { type: [String], default: undefined },
    description: String,
    capacity: { type: Number, min: 1, required: true },
    schedule: String,
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    revision: { type: Number, default: 0 },
    notebook: { type: Schema.Types.Mixed },
});
