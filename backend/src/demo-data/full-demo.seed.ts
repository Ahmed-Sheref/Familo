import bcrypt from 'bcrypt';
import { DateTime } from 'luxon';
import { Attendance } from '../models/attendance.model.js';
import { Enrollment } from '../models/enrollment.model.js';
import { Group } from '../models/group.model.js';
import { Invoice } from '../models/invoice.model.js';
import { CreditTransaction } from '../models/lesson-credit-transaction.model.js';
import { Session } from '../models/lesson-session.model.js';
import { Payment } from '../models/payment.model.js';
import { Student } from '../models/student.model.js';
import { SubscriptionPlan } from '../models/subscription-plan.model.js';
import { Subscription } from '../models/subscription.model.js';
import { AppSettings } from '../models/teacher-settings.model.js';
import { User } from '../models/user.model.js';
import { recordAttendance, updateSession } from '../services/attendance.service.js';
import { dashboard } from '../services/dashboard.service.js';
import { saveEnrollment } from '../services/enrollments.service.js';
import { adjustCredits } from '../services/lesson-credits.service.js';
import { createPayment } from '../services/payments.service.js';
import { createMakeup, createSessions } from '../services/sessions.js';
import { createSubscription } from '../services/subscriptions.service.js';
import { assert } from '../utils/errors.js';
import {
    attendanceSchema,
    makeupSchema,
    paymentSchema,
    sessionSchema,
    subscriptionSchema,
} from '../validators/request-schemas.js';

const version = 'familo-demo-v1';
const studentNames = [
    'أحمد محمد',
    'مريم علي',
    'عمر حسن',
    'سلمى خالد',
    'يوسف محمود',
    'نور أحمد',
    'ملك إبراهيم',
    'آدم مصطفى',
    'هنا سامح',
    'سيف طارق',
    'ليلى شريف',
    'زياد عادل',
];

export async function demoSummary(owner: string)
{
    const [students, groups, subscriptions, lessons, payments, invoices, credits] = await Promise.all([
        Student.countDocuments({ owner }),
        Group.countDocuments({ owner }),
        Subscription.countDocuments({ owner }),
        Session.countDocuments({ owner }),
        Payment.countDocuments({ owner }),
        Invoice.countDocuments({ owner }),
        CreditTransaction.countDocuments({ owner }),
    ]);
    return { students, groups, subscriptions, lessons, payments, invoices, creditTransactions: credits };
}

/** Seed only this explicitly marked demo workspace. Reruns preserve edits and resume unfinished setup. */
export async function seedDemoWorkspace(input: { email: string; password: string; now?: Date; })
{
    const email = input.email.trim().toLowerCase();
    assert(
        input.password.length >= 8 && Buffer.byteLength(input.password, 'utf8') <= 72,
        'Demo password must have 8+ characters and at most 72 UTF-8 bytes.',
    );
    let user = await User.findOne({ email }).select('+demoSeed');
    if (user)
    {
        assert(
            user.demoSeed === version || user.demoSeed === `${version}:building`,
            'This email already belongs to a non-demo account. It was not changed.',
            409,
        );
        if (user.demoSeed === version)
        {
            return { userId: String(user._id), created: false, ...await demoSummary(String(user._id)) };
        }
    }
    else
    {
        user = await User.create(
            {
                name: 'مدرس FAMILO التجريبي',
                email,
                role: 'teacher',
                passwordHash: await bcrypt.hash(input.password, 12),
                demoSeed: `${version}:building`,
            },
        );
    }

    const owner = String(user._id);
    const now = DateTime.fromJSDate(input.now ?? user.createdAt).setZone('Africa/Cairo');
    const periodStart = now.minus({ days: 14 }).startOf('day');
    const periodEnd = now.plus({ days: 16 }).endOf('day');
    const at = (days: number, hour: number) =>
        now.plus({ days }).set({ hour, minute: 0, second: 0, millisecond: 0 });
    const iso = (date: DateTime) => date.toUTC().toISO()!;

    await AppSettings.updateOne({ owner },
    {
        $setOnInsert:
        {
            owner,
            businessName: 'FAMILO — تجربة جاهزة',
            currency: 'SAR',
            timezone: 'Africa/Cairo',
            lowCreditThreshold: 3,
            expiryWarningDays: 7,
        },
    }, { upsert: true });
    const planDefinitions = [
        { name: 'شهري — 8 حصص', type: 'monthly', price: 80000, quota: 8, durationDays: 30 },
        { name: 'شهري — 12 حصة', type: 'monthly', price: 120000, quota: 12, durationDays: 30 },
        { name: 'فصل دراسي — غير محدود', type: 'term', price: 300000, quota: null, durationDays: 90 },
    ];
    const plans = [];
    for (const plan of planDefinitions)
    {
        plans.push(
            await SubscriptionPlan.findOneAndUpdate({ owner, name: plan.name },
            {
                $setOnInsert: { owner, ...plan },
            }, { upsert: true, new: true, runValidators: true }),
        );
    }
    const groupDefinitions = [
        {
            name: 'الرياضيات — أولى ثانوي',
            subject: 'الرياضيات',
            capacity: 8,
            schedule: 'السبت والثلاثاء، الساعة ٣ مساءً',
            description: 'مجموعة تجريبية: حضور وغياب وأرصدة مستقلة لكل طالب.',
        },
        {
            name: 'الإنجليزي — تانية ثانوي',
            subject: 'اللغة الإنجليزية',
            capacity: 10,
            schedule: 'الأحد والأربعاء، الساعة ٥ مساءً',
            description: 'مجموعة تجريبية تشمل اشتراكات شهرية واشتراك فصل غير محدود.',
        },
    ];
    const groups = [];
    for (const group of groupDefinitions)
    {
        groups.push(
            await Group.findOneAndUpdate({ owner, name: group.name }, { $setOnInsert: { owner, ...group } },
            {
                upsert: true,
                new: true,
                runValidators: true,
            }),
        );
    }

    const students: any[] = [];
    const enrollments: any[] = [];
    const subscriptions: any[] = [];
    const prices = [80000, 80000, 75000, 85000, 80000, 90000, 100000, 100000, 110000, 300000, 120000, 70000];
    for (const [index, fullName] of studentNames.entries())
    {
        const phone = `0100000${String(index + 1).padStart(4, '0')}`;
        const student = await Student.findOneAndUpdate({ owner, phone },
        {
            $setOnInsert:
            {
                owner,
                fullName,
                phone,
                guardianName: `ولي أمر ${fullName.split(' ')[0]}`,
                guardianPhone: `0110000${String(index + 1).padStart(4, '0')}`,
                email: `student${index + 1}@example.test`,
                address: 'عنوان تجريبي — القاهرة',
                registrationDate: now.minus({ days: 50 }).toJSDate(),
                status: 'active',
                notes: 'بيانات وهمية للتجربة فقط. يمكنك تعديلها وتجربة كل الوظائف داخل هذا الحساب.',
            },
        }, { upsert: true, new: true, runValidators: true });
        students.push(student);
        const group = index < 5 ? groups[0] : index < 10 ? groups[1] : undefined;
        const subject = group?.subject ?? (index === 10 ? 'الرياضيات' : 'اللغة الإنجليزية');
        let enrollment = await Enrollment.findOne({ owner, student: student._id, subject });
        if (!enrollment)
        {
            enrollment = await saveEnrollment(owner,
            {
                student: String(student._id),
                group: group ? String(group._id) : undefined,
                subject,
                status: 'active',
            });
        }
        enrollments.push(enrollment);

        let previous: any;
        if (index === 0)
        {
            previous = await ensureSubscription(enrollment,
            {
                type: 'monthly',
                quota: 8,
                price: 65000,
                startsAt: iso(periodStart.minus({ months: 1 })),
                endsAt: iso(periodStart.minus({ milliseconds: 1 })),
            });
            const historical = await ensureLesson(
                'مراجعة الرياضيات — الفترة السابقة',
                periodStart.minus({ days: 2 }).set({ hour: 15 }),
                { enrollment: String(enrollment._id), subject },
            );
            await completeWithAttendance(historical, () => ({ status: 'present', deduct: null }));
            await pay(previous, 65000, now.minus({ days: 20 }), `previous:${index}`, 'cash');
        }
        const unlimited = index === 9;
        const expired = index === 11;
        const sub = await ensureSubscription(enrollment,
        {
            type: unlimited ? 'term' : 'monthly',
            termName: unlimited ? 'الفصل الدراسي التجريبي' : '',
            plan: String(plans[unlimited ? 2 : index === 3 ? 1 : 0]!._id),
            quota: unlimited ? null : index === 3 ? 12 : 8,
            price: prices[index]!,
            discount: index === 3 ? 5000 : 0,
            startsAt: iso(
                expired
                    ? now.minus({ days: 60 }).startOf('day')
                    : unlimited
                    ? now.minus({ days: 30 }).startOf('day')
                    : periodStart,
            ),
            endsAt: iso(
                expired
                    ? now.minus({ days: 31 }).endOf('day')
                    : unlimited
                    ? now.plus({ days: 60 }).endOf('day')
                    : periodEnd,
            ),
            previousSubscription: previous ? String(previous._id) : undefined,
        });
        subscriptions.push(sub);
    }

    const missed: Record<string, any> = {};
    for (const [lessonIndex, days] of [-12, -10, -8, -6, -4, -2].entries())
    {
        const lesson = await ensureLesson(`الرياضيات — الدرس ${lessonIndex + 1}`, at(days, 15),
        {
            group: String(groups[0]!._id),
            subject: groups[0]!.subject,
        });
        await completeWithAttendance(lesson, attendance =>
        {
            const index = students.findIndex(student => String(student._id) === String(attendance.student));
            if (index === 0 && lessonIndex === 0)
            {
                missed.charged = attendance;
                return { status: 'absent', deduct: true };
            }
            if (index === 1 && lessonIndex === 1)
            {
                missed.uncharged = attendance;
                return { status: 'absent', deduct: false };
            }
            if (index === 3 && lessonIndex === 2)
            {
                missed.pendingCharged = attendance;
                return { status: 'absent', deduct: true };
            }
            if (index === 2 && lessonIndex === 3)
            {
                return { status: 'excused', deduct: false };
            }
            return { status: index === 3 && lessonIndex === 4 ? 'late' : 'present', deduct: null };
        });
    }
    for (const [lessonIndex, days] of [-11, -7, -3].entries())
    {
        const lesson = await ensureLesson(`اللغة الإنجليزية — الدرس ${lessonIndex + 1}`, at(days, 17),
        {
            group: String(groups[1]!._id),
            subject: groups[1]!.subject,
        });
        await completeWithAttendance(lesson, attendance =>
        {
            if (String(attendance.student) === String(students[8]._id) && lessonIndex === 2)
            {
                missed.pendingUncharged = attendance;
                return { status: 'absent', deduct: false };
            }
            return (
                {
                    status: String(attendance.student) === String(students[7]._id) && lessonIndex === 1
                        ? 'late'
                        : 'present',
                    deduct: null,
                }
            );
        });
    }
    await makeup(missed.charged, at(-1, 10), true);
    await makeup(missed.uncharged, at(-1, 11), true);
    await makeup(missed.pendingCharged, at(1, 16), false);
    await makeup(missed.pendingUncharged, at(1, 18), false);

    const individual = await ensureLesson('ليلى — حصة فردية في الرياضيات', at(-1, 14),
    {
        enrollment: String(enrollments[10]._id),
        subject: 'الرياضيات',
    });
    await completeWithAttendance(individual, () => ({ status: 'present', deduct: null }));
    await adjustCredits(owner,
    {
        subscription: String(subscriptions[10]._id),
        credits: 1,
        reason: 'حصة هدية تجريبية — مثال على تعديل رصيد موثق',
        idempotencyKey: `${version}:gift`,
        overrideInsufficient: false,
    });

    for (const [days, hour, groupIndex] of [[0, 15, 0], [0, 17, 1], [2, 15, 0], [3, 17, 1]])
    {
        const group = groups[groupIndex!]!;
        await ensureLesson(`${group.subject} — ${days === 0 ? 'حصة اليوم' : 'حصة قادمة'}`, at(days!, hour!),
        {
            group: String(group._id),
            subject: group.subject,
        });
    }
    await ensureLesson('ليلى — متابعة فردية اليوم', at(0, 19),
    {
        enrollment: String(enrollments[10]._id),
        subject: 'الرياضيات',
    });
    const cancelled = await ensureLesson('الرياضيات — موعد ملغي للتجربة', at(-5, 15),
    {
        group: String(groups[0]!._id),
        subject: 'الرياضيات',
    });
    if (cancelled.status === 'scheduled')
    {
        await updateSession(owner, String(cancelled._id), { status: 'cancelled' });
    }

    const payments = [40000, 30000, 0, 80000, 40000, 90000, 50000, 0, 110000, 150000, 60000, 30000];
    const methods = ['cash', 'instapay', 'bank_transfer', 'wallet'];
    for (const [index, amount] of payments.entries())
    {
        if (amount > 0)
        {
            await pay(
                subscriptions[index],
                amount,
                now.minus({ minutes: index }),
                `current:${index}`,
                methods[index % methods.length]!,
            );
        }
    }
    await pay(subscriptions[0], 40000, now, 'current:0:installment-2', 'instapay');
    await Student.updateOne({ owner, _id: students[11]._id }, { $set: { status: 'inactive' } });
    await dashboard(owner); // Persist alerts from the actual demo records.
    await User.updateOne({ _id: user._id, demoSeed: `${version}:building` }, { $set: { demoSeed: version } });
    return { userId: owner, created: true, ...await demoSummary(owner) };

    async function ensureSubscription(enrollment: any, values: Record<string, unknown>)
    {
        const existing = await Subscription.findOne(
            { owner, enrollment: enrollment._id, startsAt: new Date(String(values.startsAt)) },
        );
        if (existing)
        {
            return existing;
        }
        return createSubscription(
            owner,
            subscriptionSchema.parse({ enrollment: String(enrollment._id), ...values }),
        );
    }
    async function ensureLesson(
        title: string,
        startsAt: DateTime,
        target: { group?: string; enrollment?: string; subject: string; },
    )
    {
        const existing = await Session.findOne({ owner, title, startsAt: startsAt.toJSDate() });
        if (existing)
        {
            return existing;
        }
        return (await createSessions(
            owner,
            sessionSchema.parse(
                {
                    title,
                    type: target.group ? 'group' : 'individual',
                    ...target,
                    startsAt: iso(startsAt),
                    endsAt: iso(startsAt.plus({ hours: 1 })),
                    notes: 'حصة تجريبية يمكنك تعديلها أو تسجيل حضورها.',
                },
            ),
        ))[0]!;
    }
    async function completeWithAttendance(
        lesson: any,
        decision: (attendance: any) => { status: string; deduct: boolean | null; },
    )
    {
        if (lesson.status === 'scheduled')
        {
            await updateSession(owner, String(lesson._id), { status: 'completed' });
        }
        for (const attendance of await Attendance.find({ owner, session: lesson._id }))
        {
            const chosen = decision(attendance);
            if (attendance.status !== 'pending')
            {
                continue;
            }
            await recordAttendance(
                owner,
                String(attendance._id),
                attendanceSchema.parse(
                    {
                        expectedVersion: attendance.version,
                        ...chosen,
                        notes: chosen.status === 'absent'
                            ? 'غياب تجريبي — جرّب مراجعة قرار الخصم أو حصة التعويض.'
                            : 'سجل تجريبي للحضور.',
                    },
                ),
            );
        }
    }
    async function makeup(original: any, startsAt: DateTime, completed: boolean)
    {
        const existing = await Session.findOne(
            { owner, makeupOf: original._id, status: { $ne: 'cancelled' } },
        );
        const lesson = existing
            ?? await createMakeup(
                owner,
                makeupSchema.parse(
                    {
                        attendance: String(original._id),
                        startsAt: iso(startsAt),
                        endsAt: iso(startsAt.plus({ hours: 1 })),
                        notes: 'تعويض تجريبي مرتبط بالغياب الأصلي. الخصم يتبع السياسة تلقائياً.',
                    },
                ),
            );
        if (completed)
        {
            await completeWithAttendance(lesson, () => ({ status: 'present', deduct: null }));
        }
    }
    async function pay(subscription: any, amount: number, paymentDate: DateTime, key: string, method: string)
    {
        const invoice = await Invoice.findOne({ owner, subscription: subscription._id });
        assert(invoice, 'Demo invoice was not created.');
        await createPayment(
            owner,
            paymentSchema.parse(
                {
                    student: String(subscription.student),
                    paymentDate: iso(paymentDate),
                    amount,
                    method,
                    reference: `DEMO-${key}`,
                    notes: 'دفعة تجريبية وهمية لا تمثل تحصيلاً حقيقياً.',
                    idempotencyKey: `${version}:${key}`,
                    allocations: [{ invoice: String(invoice._id), amount }],
                },
            ),
        );
    }
}
