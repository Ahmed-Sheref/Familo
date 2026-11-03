import { createHash } from 'node:crypto';
import type { z } from 'zod';
import { Enrollment } from '../models/enrollment.model.js';
import { Group } from '../models/group.model.js';
import { User } from '../models/user.model.js';
import { assert } from '../utils/errors.js';
import { transaction } from '../utils/transaction.js';
import type { createGroupSchema } from '../validators/request-schemas.js';
import { resolveStudent } from './student-selection.service.js';
import { audit } from './workspace-access.js';

export async function createGroup(owner: string, input: z.infer<typeof createGroupSchema>)
{
    const { students, requestKey, ...fields } = input;
    const fingerprint = createHash('sha256').update(JSON.stringify({ ...fields, students })).digest('hex');
    return transaction(async session =>
    {
        if (requestKey)
        {
            await User.updateOne({ _id: owner }, { $inc: { __v: 1 } }, { session });
            const previous = await Group.findOne({ owner, creationRequestKey: requestKey }).session(session);
            if (previous)
            {
                assert(
                    previous.creationFingerprint === fingerprint,
                    'تغيرت بيانات الطلب؛ ابدأ محاولة جديدة',
                    409,
                );
                return previous;
            }
        }
        assert(!students.length || fields.status === 'active', 'لا يمكن إضافة طلاب لمجموعة غير نشطة');
        assert(
            fields.capacity == null || students.length <= fields.capacity,
            'المجموعة وصلت إلى الحد الأقصى',
            409,
        );
        const existing = students.flatMap(student => 'student' in student ? [student.student] : []);
        assert(new Set(existing).size === existing.length, 'الطالب موجود في المجموعة بالفعل', 409);
        const [group] = await Group.create([
            {
                owner,
                ...fields,
                ...(requestKey ? { creationRequestKey: requestKey, creationFingerprint: fingerprint } : {}),
            },
        ], { session });
        for (const inputStudent of students)
        {
            const student = await resolveStudent(owner, inputStudent, session);
            const [enrollment] = await Enrollment.create([
                {
                    owner,
                    group: group._id,
                    student: student._id,
                    subject: group.subject,
                    subjects: group.subjects,
                },
            ], { session });
            await audit(owner, 'enrollment.create', 'Enrollment', enrollment._id, session);
        }
        await audit(owner, 'groups.create', 'Group', group._id, session);
        return group;
    });
}
