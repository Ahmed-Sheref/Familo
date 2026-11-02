import { createModel } from './create-model.js';
import { ownershipFields } from './model-fields.js';

export const Notification = createModel(
    'Notification',
    {
        ...ownershipFields,
        key: { type: String, required: true },
        type: { type: String, required: true },
        title: String,
        message: String,
        href: String,
        read: { type: Boolean, default: false },
        active: { type: Boolean, default: true },
    },
    [[{ owner: 1, key: 1 }, { unique: true }]],
);
