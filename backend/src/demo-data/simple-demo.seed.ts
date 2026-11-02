import bcrypt from 'bcrypt';
import { DateTime } from 'luxon';
import { createHash } from 'node:crypto';
import { DEFAULT_TIMEZONE } from '../config/timezone.js';
import { AppSettings } from '../models/teacher-settings.model.js';
import { User } from '../models/user.model.js';
import {
    createNotebook,
    newNotebook,
    notebookData,
    notebookLesson,
    recordNotebookLesson,
} from '../services/lesson-register.service.js';
import { scheduleInput, scheduleNotebook } from '../services/lesson-schedule.service.js';
import { assert } from '../utils/errors.js';
import { transaction } from '../utils/transaction.js';

const marker = 'familo-simple-demo-v1';
function key(owner: string, name: string)
{
    const hash = createHash('sha256').update(`${marker}:${owner}:${name}`).digest('hex');
    return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${
        hash.slice(20, 32)
    }`;
}
export async function seedSimpleDemo(email: string, password: string)
{
    let teacher = await User.findOne({ email: email.toLowerCase() }).select(
        '+passwordHash +demoSeed +demoNotebookSeed',
    );
    if (teacher)
    {
        assert(
            teacher.demoSeed === marker && await bcrypt.compare(password, teacher.passwordHash),
            'هذا البريد مستخدم بالفعل؛ لن نغيّر الحساب الموجود.',
            409,
        );
        if (teacher.demoNotebookSeed === 'ready')
        {
            return { owner: String(teacher._id), created: false };
        }
    }
    else
    {
        const passwordHash = await bcrypt.hash(password, 12);
        teacher = await transaction(async session =>
        {
            const [user] = await User.create([
                {
                    name: 'مدرس التجربة',
                    email: email.toLowerCase(),
                    passwordHash,
                    role: 'teacher',
                    demoSeed: marker,
                },
            ], { session });
            await AppSettings.create([
                {
                    owner: user._id,
                    businessName: 'مساحتي التجريبية',
                    currency: 'SAR',
                    timezone: DEFAULT_TIMEZONE,
                },
            ], { session });
            return user;
        });
    }
    const owner = String(teacher._id);
    const anchor = DateTime.fromJSDate(teacher.createdAt).setZone(DEFAULT_TIMEZONE).startOf('day');
    const group = await createNotebook(
        owner,
        newNotebook.parse(
            {
                kind: 'group',
                name: 'مجموعة الرياضيات',
                subject: 'الرياضيات',
                students: [{ fullName: 'عمر' }, { fullName: 'ليلى' }],
                rules: { mode: 'lessons', quota: 3, price: 15000 },
                requestKey: key(owner, 'group'),
            },
        ),
    );
    const individual = await createNotebook(
        owner,
        newNotebook.parse(
            {
                kind: 'individual',
                name: 'آدم',
                subject: 'الإنجليزي',
                students: [{ fullName: 'آدم' }],
                rules: { mode: 'lessons', quota: 2, price: 10000 },
                requestKey: key(owner, 'individual'),
            },
        ),
    );
    const groupBook: any = await notebookData(owner, 'group', group._id);
    const individualBook: any = await notebookData(owner, 'individual', individual._id);
    for (
        const [label, book, day, hour] of [['group-first', groupBook, -3, 16], [
            'group-second',
            groupBook,
            -2,
            16,
        ], ['individual-first', individualBook, -1, 18]] as const
    )
    {
        await recordNotebookLesson(
            owner,
            book.kind,
            String(book._id),
            notebookLesson.parse(
                {
                    startsAt: anchor.plus({ days: day }).set({ hour }).toUTC().toISO(),
                    status: 'completed',
                    rows: book.members.map((member: any) => (
                        {
                            enrollment: String(member._id),
                            status: label === 'group-second' && member.student.fullName === 'ليلى'
                                ? 'absent'
                                : 'present',
                        }
                    )),
                    requestKey: key(owner, label),
                },
            ),
        );
    }
    for (
        const [label, book, day, hour] of [['group-today', groupBook, 0, 16], [
            'individual-today',
            individualBook,
            0,
            18,
        ], ['group-tomorrow', groupBook, 1, 16]] as const
    )
    {
        await scheduleNotebook(
            owner,
            scheduleInput.parse(
                {
                    kind: book.kind,
                    book: String(book._id),
                    startsAt: anchor.plus({ days: day }).set({ hour }).toUTC().toISO(),
                    duration: 60,
                    requestKey: key(owner, label),
                },
            ),
        );
    }
    await User.updateOne({ _id: owner }, { $set: { demoNotebookSeed: 'ready' } });
    return { owner, created: true, date: anchor.toISODate() };
}
