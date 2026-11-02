import { createModel } from './create-model.js';

export const User = createModel('User',
{
    name: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, unique: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['teacher', 'admin'], default: 'teacher' },
    tokenVersion: { type: Number, default: 0, select: false },
    demoSeed: { type: String, select: false },
    demoNotebookSeed: { type: String, select: false },
});
