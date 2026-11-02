import { DEFAULT_TIMEZONE } from '../config/timezone.js';
import { createModel } from './create-model.js';
import { ownershipFields } from './model-fields.js';

export const AppSettings = createModel(
    'AppSettings',
    {
        ...ownershipFields,
        businessName: { type: String, default: 'FAMILO' },
        currency: { type: String, default: 'SAR' },
        timezone: { type: String, default: DEFAULT_TIMEZONE },
        lowCreditThreshold: { type: Number, default: 3 },
        expiryWarningDays: { type: Number, default: 7 },
        carryover: { type: Boolean, default: false },
        trialChargeable: { type: Boolean, default: false },
    },
    [[{ owner: 1 }, { unique: true }]],
);
