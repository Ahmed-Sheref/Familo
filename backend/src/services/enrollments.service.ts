import { Enrollment } from '../models/enrollment.model.js';
import { Group } from '../models/group.model.js';
import { Student } from '../models/student.model.js';
import { assert } from '../utils/errors.js';
import { transaction } from '../utils/transaction.js';
import { audit, owned } from './workspace-access.js';
export async function saveEnrollment(
    owner: string,
    input: { student: string; group?: string; subject: string; status: string; },
    id?: string,
)
{
    return transaction(async (session) =>
    {
        const previous = id ? await owned(Enrollment, owner, id, session) : null;
        if (previous)
        {
            assert(
                String(previous.student) === input.student
                    && String(previous.group ?? '') === (input.group ?? '')
                    && previous.subject === input.subject,
                'لا يمكن تغيير هوية التسجيل؛ أوقف التسجيل وأنشئ تسجيلاً جديداً',
            );
        }
        const student = await owned(Student, owner, input.student, session);
        assert(input.status !== 'active' || student.status === 'active', 'لا يمكن تسجيل طالب غير نشط');
        let notebook: unknown;
        let subjects: string[] | undefined;
        if (input.group)
        {
            const group = await Group.findOneAndUpdate(
                { _id: input.group, owner },
                { $inc: { revision: 1 } },
                { new: true, session },
            );
            assert(group, 'المجموعة غير موجودة', 404);
            notebook = group.notebook;
            if (!input.subject)
            {
                input.subject = group.subject ?? '';
            }
            subjects = group.subjects?.length ? group.subjects : input.subject ? [input.subject] : [];
            if (input.status === 'active')
            {
                assert(group.status === 'active', 'المجموعة غير نشطة');
                assert(
                    !group.subject || group.subject === input.subject
                        || group.subjects?.includes(input.subject),
                    'مادة التسجيل يجب أن تطابق مادة المجموعة',
                );
                const count = await Enrollment.countDocuments(
                    { owner, group: input.group, status: 'active', ...(id ? { _id: { $ne: id } } : {}) },
                ).session(session);
                assert(group.capacity == null || count < group.capacity, 'المجموعة وصلت إلى الحد الأقصى', 409);
            }
        }
        const result = previous
            ? (Object.assign(previous, input), await previous.save({ session }))
            : (await Enrollment.create([{ owner, ...input, subjects, ...(notebook ? { notebook } : {}) }],
            {
                session,
            }))[0];
        await audit(
            owner,
            previous ? 'enrollment.update' : 'enrollment.create',
            'Enrollment',
            result._id,
            session,
        );
        return result;
    });
}
