import type { ClientSession } from 'mongoose';
import type { z } from 'zod';
import { Student } from '../models/student.model.js';
import { assert } from '../utils/errors.js';
import type { studentSelection } from '../validators/request-schemas.js';
import { owned } from './workspace-access.js';

export async function resolveStudent(
    owner: string,
    input: z.infer<typeof studentSelection>,
    session: ClientSession,
)
{
    if ('student' in input)
    {
        const student = await owned(Student, owner, input.student, session);
        assert(student.status === 'active', 'اختر طالباً نشطاً');
        return student;
    }
    return (await Student.create([{ owner, ...input }], { session }))[0];
}
