import { Schema } from 'mongoose';
export const reference = (model: string, required = true) => (
    { type: Schema.Types.ObjectId, ref: model, required }
);
export const moneyField = { type: Number, required: true, min: 0, validate: Number.isSafeInteger };
export const ownershipFields = { owner: reference('User') };
