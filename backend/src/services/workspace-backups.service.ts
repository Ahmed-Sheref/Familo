import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { models } from '../models/model-registry.js';
import { User } from '../models/user.model.js';
import { assert } from '../utils/errors.js';
import { transaction } from '../utils/transaction.js';
import { lockCalendar } from './schedule-conflicts.js';
import { audit } from './workspace-access.js';

const businessModels = Object.entries(models).filter(([name]) =>
    !['User', 'AuditLog', 'Notification'].includes(name)
);
const objectId = /^[a-f\d]{24}$/i;
const references: Record<string, Record<string, string>> =
{
    Enrollment: { student: 'Student', group: 'Group' },
    Subscription:
    {
        student: 'Student',
        enrollment: 'Enrollment',
        plan: 'SubscriptionPlan',
        previousSubscription: 'Subscription',
    },
    Session:
    {
        student: 'Student',
        group: 'Group',
        enrollment: 'Enrollment',
        replaces: 'Session',
        makeupOf: 'Attendance',
    },
    Attendance:
    {
        student: 'Student',
        enrollment: 'Enrollment',
        session: 'Session',
        subscription: 'Subscription',
    },
    CreditTransaction:
    {
        student: 'Student',
        enrollment: 'Enrollment',
        subscription: 'Subscription',
        session: 'Session',
        attendance: 'Attendance',
        reversalOf: 'CreditTransaction',
    },
    Invoice: { student: 'Student', subscription: 'Subscription' },
    Payment: { student: 'Student' },
    PaymentReversal: { payment: 'Payment', student: 'Student' },
    AttendanceCorrection: { attendance: 'Attendance' },
};
function folder(owner: string)
{
    assert(objectId.test(owner), 'الحساب غير صالح');
    return resolve(process.env.FAMILO_BACKUP_DIR ?? '.data/backups', owner);
}
export async function createSnapshot(owner: string)
{
    return transaction(async session =>
    {
        await lockCalendar(owner, session);
        const collections: Record<string, any[]> = {};
        // Sequential reads share the same MongoDB transaction snapshot.
        for (const [name, model] of businessModels)
        {
            collections[name] = await model.find({ owner }).session(session).lean();
        }
        return (
            { format: 'familo-backup', version: 1, owner, createdAt: new Date().toISOString(), collections }
        );
    });
}
export async function saveBackup(owner: string)
{
    const snapshot = await createSnapshot(owner);
    const directory = folder(owner);
    await mkdir(directory, { recursive: true });
    const name = `${snapshot.createdAt.replace(/[:.]/g, '-')}-${randomUUID()}.json`;
    const temporary = resolve(directory, `${name}.tmp`);
    await writeFile(temporary, JSON.stringify(snapshot), { encoding: 'utf8', mode: 0o600 });
    await rename(temporary, resolve(directory, name));
    const old = (await readdir(directory)).filter(n => n.endsWith('.json')).sort().reverse().slice(14);
    for (const item of old)
    {
        await unlink(resolve(directory, item));
    }
    return { name, createdAt: snapshot.createdAt };
}
export async function listBackups(owner: string)
{
    await mkdir(folder(owner), { recursive: true });
    return (await readdir(folder(owner))).filter(n => n.endsWith('.json')).sort().reverse().map(name => (
        { name, createdAt: name.slice(0, 10) }
    ));
}
export async function readBackup(owner: string, name: string)
{
    assert(/^\d{4}-\d{2}-\d{2}T[\da-fTZ-]+\.json$/i.test(name), 'اسم النسخة غير صالح');
    assert((await listBackups(owner)).some(b => b.name === name), 'النسخة غير موجودة', 404);
    return JSON.parse(await readFile(resolve(folder(owner), name), 'utf8'));
}
export async function validateSnapshot(owner: string, input: any)
{
    assert(
        input?.format === 'familo-backup' && input.version === 1 && input.owner === owner,
        'اختر نسخة FAMILO لنفس الحساب',
    );
    assert(input.collections && typeof input.collections === 'object', 'ملف النسخة غير صالح');
    const names = businessModels.map(([name]) => name);
    assert(
        Object.keys(input.collections).length === names.length
            && Object.keys(input.collections).every(n => names.includes(n)),
        'النسخة لا تحتوي كل السجلات المطلوبة',
    );
    const ids = new Map<string, Set<string>>();
    let count = 0;
    for (const [name, model] of businessModels)
    {
        const documents = input.collections[name];
        assert(Array.isArray(documents) && documents.length <= 100000, 'حجم النسخة غير صالح');
        count += documents.length;
        const index = new Set<string>();
        for (const doc of documents)
        {
            assert(
                doc && String(doc.owner) === owner && objectId.test(String(doc._id))
                    && !index.has(String(doc._id)),
                'سجلات النسخة غير صالحة',
            );
            assert(!doc.createdBy || String(doc.createdBy) === owner, 'النسخة تحتوي حساباً مختلفاً');
            index.add(String(doc._id));
            await new model(doc).validate();
        }
        ids.set(name, index);
    }
    for (const [name] of businessModels)
    {
        for (const doc of input.collections[name])
        {
            for (const [key, target] of Object.entries(references[name] ?? {}))
            {
                assert(!doc[key] || ids.get(target)?.has(String(doc[key])), 'توجد روابط ناقصة في النسخة');
            }
            if (name === 'Payment')
            {
                assert(
                    doc.allocations.every((a: any) => ids.get('Invoice')?.has(String(a.invoice))),
                    'توزيعات الدفعات غير صالحة',
                );
            }
        }
    }
    const indexed = Object.fromEntries(
        businessModels.map((
            [name],
        ) => [name, new Map<string, any>(input.collections[name].map((doc: any) => [String(doc._id), doc]))]),
    );
    const paid = new Map<string, number>();
    for (const payment of input.collections.Payment)
    {
        assert(
            payment.allocations.reduce((sum: number, a: any) => sum + a.amount, 0) === payment.amount,
            'مبلغ الدفعة لا يطابق توزيعاتها',
        );
        for (const allocation of payment.allocations)
        {
            const invoice = indexed.Invoice!.get(String(allocation.invoice));
            assert(String(invoice.student) === String(payment.student), 'الدفعة مرتبطة بطالب مختلف');
            if (!payment.reversedAt)
            {
                paid.set(String(invoice._id), (paid.get(String(invoice._id)) ?? 0) + allocation.amount);
            }
        }
    }
    for (const invoice of input.collections.Invoice)
    {
        const sub = indexed.Subscription!.get(String(invoice.subscription));
        assert(String(sub.student) === String(invoice.student), 'الفاتورة مرتبطة بطالب مختلف');
        assert(
            invoice.finalAmount === invoice.originalAmount - invoice.discount
                && invoice.outstandingAmount === invoice.finalAmount - invoice.paidAmount
                && invoice.paidAmount === (paid.get(String(invoice._id)) ?? 0),
            'أرصدة الفواتير لا تطابق سجل الدفعات',
        );
    }
    for (const name of ['Subscription', 'Attendance', 'CreditTransaction'])
    {
        for (const doc of input.collections[name])
        {
            const enrollment = indexed.Enrollment!.get(String(doc.enrollment));
            assert(String(enrollment.student) === String(doc.student), 'سجل الطالب مرتبط بقيد مختلف');
        }
    }
    assert(input.collections.AppSettings.length <= 1, 'الإعدادات مكررة');
    return (
        {
            createdAt: input.createdAt,
            records: count,
            students: input.collections.Student.length,
            lessons: input.collections.Session.length,
        }
    );
}
export async function restoreSnapshot(owner: string, input: any)
{
    const preview = await validateSnapshot(owner, input);
    // A fresh recovery copy is created before replacing the current workspace.
    await saveBackup(owner);
    return transaction(async session =>
    {
        await lockCalendar(owner, session);
        for (const [name, model] of businessModels)
        {
            const foreign = await model.exists(
                { owner: { $ne: owner }, _id: { $in: input.collections[name].map((d: any) => d._id) } },
            ).session(session);
            assert(!foreign, 'معرّفات النسخة تتعارض مع حساب آخر', 409);
            await model.deleteMany({ owner }).session(session);
            if (input.collections[name].length)
            {
                await model.insertMany(input.collections[name], { session, ordered: true });
            }
        }
        await audit(owner, 'backup.restore', 'User', owner, session, preview);
        return preview;
    });
}
export async function runDailyBackups()
{
    const users = await User.find().select('_id').lean();
    const today = new Date().toISOString().slice(0, 10);
    for (const user of users)
    {
        const owner = String(user._id);
        if (!(await listBackups(owner)).some(b => b.createdAt === today))
        {
            await saveBackup(owner);
        }
    }
}
export function startAutomaticBackups()
{
    if (process.env.NODE_ENV === 'test')
    {
        return;
    }
    let running = false;
    const run = async () =>
    {
        if (running)
        {
            return;
        }
        running = true;
        try
        {
            await runDailyBackups();
        }
        catch (error)
        {
            console.error('Automatic backup failed:', (error as Error).message);
        }
        finally
        {
            running = false;
        }
    };
    void run();
    setInterval(() => void run(), 60 * 60 * 1000).unref();
}
