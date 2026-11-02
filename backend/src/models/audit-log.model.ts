import { Schema } from 'mongoose';
import { createModel } from './create-model.js';
import { ownershipFields, reference } from './model-fields.js';

export const AuditLog = createModel(
    'AuditLog',
    {
        ...ownershipFields,
        actor: reference('User'),
        action: String,
        entity: String,
        entityId: Schema.Types.ObjectId,
        details: Schema.Types.Mixed,
    },
    [[{ owner: 1, createdAt: -1 }]],
);
