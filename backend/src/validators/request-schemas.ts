import { z } from 'zod';
import { lessonSubjects } from './lesson-content.js';
export const id = z.string().regex(/^[a-f\d]{24}$/i, 'معرّف غير صالح');
const text = z.string().trim().min(1).max(200);
const note = z.string().trim().max(5000).default('');
const date = z.string().datetime({ offset: true });
const amount = z.number().int().min(0).max(1_000_000_000);
const quota = z.number().int().min(1).max(10000).nullable();
export const studentSelection = z.union([
    z.object({ student: id }).strict(),
    z.object({ fullName: text, phone: z.string().trim().max(30).default('') }).strict(),
]);
export const studentSchema = z
    .object(
        {
            fullName: text,
            phone: z.string().trim().max(30).default(''),
            guardianName: z.string().max(200).default(''),
            guardianPhone: z.string().max(30).default(''),
            email: z.union([z.string().email(), z.literal('')]).default(''),
            address: z.string().max(500).default(''),
            notes: note,
            registrationDate: date.optional(),
            status: z.enum(['active', 'inactive', 'archived']).default('active'),
        },
    )
    .strict();
const groupFields = z
    .object(
        {
            name: text,
            subject: z.string().trim().max(200).default(''),
            subjects: lessonSubjects.optional(),
            description: note,
            capacity: z.number().int().min(1).max(1000).nullable().default(null),
            schedule: z.string().max(500).default(''),
            status: z.enum(['active', 'inactive']).default('active'),
        },
    )
    .strict();
function withGroupSubjects<T extends { subject: string; subjects?: string[]; }>(input: T)
{
    const subjects = input.subjects ?? (input.subject ? [input.subject] : []);
    return { ...input, subjects, subject: subjects.join('، ') };
}
export const groupSchema = groupFields.transform(withGroupSubjects);
export const createGroupSchema = groupFields.extend(
    { students: z.array(studentSelection).max(1000).default([]), requestKey: z.string().uuid().optional() },
).transform(withGroupSubjects);
export const enrollmentSchema = z
    .object(
        {
            student: id,
            group: id.optional(),
            subject: z.string().trim().max(200).default(''),
            status: z.enum(['active', 'inactive']).default('active'),
        },
    )
    .strict();
export const planSchema = z
    .object(
        {
            name: text,
            type: z.enum(['monthly', 'term']),
            price: amount,
            quota,
            durationDays: z.number().int().min(1).max(730),
            active: z.boolean().default(true),
        },
    )
    .strict()
    .superRefine((v, c) =>
    {
        if (v.type === 'monthly' && v.quota === null)
        {
            c.addIssue({ code: 'custom', message: 'الاشتراك الشهري يحتاج عدد حصص', path: ['quota'] });
        }
    });
export const subscriptionSchema = z
    .object(
        {
            enrollment: id,
            plan: id.optional(),
            type: z.enum(['monthly', 'term']),
            termName: z.string().max(200).default(''),
            startsAt: date,
            endsAt: date,
            price: amount,
            quota,
            discount: amount.default(0),
            dueDate: date.optional(),
            previousSubscription: id.optional(),
        },
    )
    .strict()
    .superRefine((v, c) =>
    {
        if (new Date(v.endsAt) <= new Date(v.startsAt))
        {
            c.addIssue({ code: 'custom', message: 'تاريخ النهاية يجب أن يلي البداية', path: ['endsAt'] });
        }
        if (v.type === 'monthly' && v.quota === null)
        {
            c.addIssue({ code: 'custom', message: 'حدد عدد الحصص', path: ['quota'] });
        }
        if (v.discount > v.price)
        {
            c.addIssue({ code: 'custom', message: 'الخصم أكبر من السعر', path: ['discount'] });
        }
    });
export const sessionSchema = z
    .object(
        {
            title: text,
            type: z.enum(['individual', 'group']),
            enrollment: id.optional(),
            group: id.optional(),
            subject: text,
            startsAt: date,
            endsAt: date,
            notes: note,
            trial: z.boolean().default(false),
            trialChargeable: z.boolean().optional(),
            repeatWeeks: z.number().int().min(1).max(52).default(1),
        },
    )
    .strict()
    .superRefine((v, c) =>
    {
        if (new Date(v.endsAt) <= new Date(v.startsAt))
        {
            c.addIssue({ code: 'custom', message: 'وقت النهاية يجب أن يلي البداية', path: ['endsAt'] });
        }
        if (new Date(v.endsAt).getTime() - new Date(v.startsAt).getTime() > 86400000)
        {
            c.addIssue({ code: 'custom', message: 'مدة الحصة أكبر من يوم', path: ['endsAt'] });
        }
        if (!(v.type === 'group' ? v.group : v.enrollment))
        {
            c.addIssue({ code: 'custom', message: 'حدد الطالب أو المجموعة', path: ['enrollment'] });
        }
    });
export const attendanceSchema = z
    .object(
        {
            expectedVersion: z.number().int().min(0),
            status: z.enum(['present', 'absent', 'excused', 'late']),
            deduct: z.boolean().nullable().default(null),
            notes: note,
            overrideInsufficient: z.boolean().default(false),
        },
    )
    .strict()
    .superRefine((v, c) =>
    {
        if (['absent', 'excused'].includes(v.status) && v.deduct === null)
        {
            c.addIssue({ code: 'custom', message: 'اختر خصم الحصة أو عدم الخصم صراحةً', path: ['deduct'] });
        }
    });
export const makeupSchema = z
    .object({ attendance: id, startsAt: date, endsAt: date, notes: note })
    .strict()
    .refine((v) => new Date(v.endsAt) > new Date(v.startsAt), 'وقت نهاية غير صالح');
export const paymentSchema = z
    .object(
        {
            student: id,
            paymentDate: date,
            amount: amount.refine((v) => v > 0, 'قيمة الدفعة يجب أن تكون موجبة'),
            method: z.enum(['cash', 'bank_transfer', 'instapay', 'wallet', 'other']),
            reference: z.string().max(200).default(''),
            notes: note,
            idempotencyKey: z.string().min(8).max(100),
            allocations: z
                .array(z.object({ invoice: id, amount: amount.refine((v) => v > 0) }).strict())
                .min(1)
                .max(100),
        },
    )
    .strict()
    .refine(
        (v) => v.allocations.reduce((s, a) => s + a.amount, 0) === v.amount,
        'مجموع التوزيعات يجب أن يساوي الدفعة',
    );
export const adjustmentSchema = z
    .object(
        {
            subscription: id,
            credits: z
                .number()
                .int()
                .min(-10000)
                .max(10000)
                .refine((v) => v !== 0),
            reason: z.string().trim().min(3).max(1000),
            idempotencyKey: z.string().min(8).max(100),
            overrideInsufficient: z.boolean().default(false),
        },
    )
    .strict();
export const settingsSchema = z
    .object(
        {
            businessName: text,
            currency: z
                .string()
                .regex(/^[A-Z]{3}$/)
                .refine((v) =>
                {
                    try
                    {
                        new Intl.NumberFormat('ar', { style: 'currency', currency: v });
                        return true;
                    }
                    catch
                    {
                        return false;
                    }
                }),
            timezone: z.string().refine((v) =>
            {
                try
                {
                    new Intl.DateTimeFormat('ar', { timeZone: v });
                    return true;
                }
                catch
                {
                    return false;
                }
            }),
            lowCreditThreshold: z.number().int().min(0).max(30),
            expiryWarningDays: z.number().int().min(0).max(90),
            carryover: z.boolean(),
            trialChargeable: z.boolean(),
        },
    )
    .strict();
export type SubscriptionInput = z.infer<typeof subscriptionSchema>;
export type AttendanceInput = z.infer<typeof attendanceSchema>;
