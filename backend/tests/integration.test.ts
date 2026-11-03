import bcrypt from 'bcrypt';
import { DateTime } from 'luxon';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import supertest from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRateLimitStore, app } from '../src/app.js';
import { seedDemoNotebooks } from '../src/demo-data/demo-lesson-register.seed.js';
import { seedDemoWorkspace } from '../src/demo-data/full-demo.seed.js';
import { seedSimpleDemo } from '../src/demo-data/simple-demo.seed.js';
import { Attendance } from '../src/models/attendance.model.js';
import { AuditLog } from '../src/models/audit-log.model.js';
import { Enrollment } from '../src/models/enrollment.model.js';
import { Group } from '../src/models/group.model.js';
import { Invoice } from '../src/models/invoice.model.js';
import { CreditTransaction } from '../src/models/lesson-credit-transaction.model.js';
import { Session } from '../src/models/lesson-session.model.js';
import { models } from '../src/models/model-registry.js';
import { Notification } from '../src/models/notification.model.js';
import { Payment } from '../src/models/payment.model.js';
import { Student } from '../src/models/student.model.js';
import { Subscription } from '../src/models/subscription.model.js';
import { AppSettings } from '../src/models/teacher-settings.model.js';
import { User } from '../src/models/user.model.js';
import { registrationRateLimitStore } from '../src/routes/api-router.js';
import { creditBalance, subscriptionViews } from '../src/services/lesson-credits.service.js';
import { notebookData as notebookDataForDemo } from '../src/services/lesson-register.service.js';
import { runDailyBackups } from '../src/services/workspace-backups.service.js';
let backupDirectory: string;
let replica: MongoMemoryReplSet;
let agent: ReturnType<typeof supertest.agent>;
let owner: string;
let hash: string;
const origin = 'http://localhost:5173';
const password = 'test-password-strong-123';
const iso = (day: number, hour = 14, month = 10) =>
    new Date(Date.UTC(2026, month - 1, day, hour)).toISOString();
function post(path: string, body: unknown)
{
    return agent
        .post(`/api${path}`)
        .set('Origin', origin)
        .set('X-Requested-With', 'Daftar')
        .send(body as any);
}
function put(path: string, body: unknown)
{
    return agent
        .put(`/api${path}`)
        .set('Origin', origin)
        .set('X-Requested-With', 'Daftar')
        .send(body as any);
}
function patch(path: string, body: unknown)
{
    return agent
        .patch(`/api${path}`)
        .set('Origin', origin)
        .set('X-Requested-With', 'Daftar')
        .send(body as any);
}
async function fixture(
    quota: number | null = 8,
    type = 'monthly',
    group?: string,
    name = 'أحمد محمد',
    subject = 'الرياضيات',
)
{
    const studentResult = await post('/students', { fullName: name, phone: '01012345678' }).expect(
        201,
    );
    const student = studentResult.body.data;
    const enrollmentResult = await post('/enrollments', { student: student._id, group, subject }).expect(201);
    const enrollment = enrollmentResult.body.data;
    const result = await post('/subscriptions',
    {
        enrollment: enrollment._id,
        type,
        quota,
        startsAt: iso(1, 0),
        endsAt: iso(31, 23),
        price: 80000,
    }).expect(201);
    return { student, enrollment, subscription: result.body.data };
}
async function lesson(enrollment: string, day = 2, group?: string)
{
    const result = await post('/sessions',
    {
        title: 'درس الجبر',
        subject: 'الرياضيات',
        type: group ? 'group' : 'individual',
        ...(group ? { group } : { enrollment }),
        startsAt: iso(day),
        endsAt: iso(day, 15),
    }).expect(201);
    const l = result.body.data[0];
    await patch(`/sessions/${l._id}`, { status: 'completed' }).expect(200);
    const attendance = (await agent.get(`/api/attendance?session=${l._id}&limit=100`).expect(200))
        .body.data;
    return { lesson: l, attendance };
}
function attend(
    id: string,
    status = 'present',
    deduct: boolean | null = null,
    expectedVersion = 0,
    overrideInsufficient = false,
)
{
    return put(`/attendance/${id}`, { expectedVersion, status, deduct, notes: '', overrideInsufficient });
}
async function balance(subscription: string)
{
    return creditBalance(subscription);
}
beforeAll(async () =>
{
    backupDirectory = await mkdtemp(join(tmpdir(), 'familo-backups-test-'));
    process.env.FAMILO_BACKUP_DIR = backupDirectory;
    replica = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
    await mongoose.connect(replica.getUri('tutor-test'));
    for (const model of Object.values(models))
    {
        await model.init();
    }
    hash = await bcrypt.hash(password, 4);
});
beforeEach(async () =>
{
    apiRateLimitStore.resetAll();
    registrationRateLimitStore.resetAll();
    for (const model of Object.values(models))
    {
        await model.deleteMany({});
    }
    const user = await User.create(
        { name: 'المعلم', email: 'teacher@example.test', passwordHash: hash, role: 'admin' },
    );
    owner = String(user._id);
    await AppSettings.create({ owner, timezone: 'Africa/Cairo' });
    agent = supertest.agent(app);
    await post('/auth/login', { email: 'teacher@example.test', password }).expect(200);
});
afterAll(async () =>
{
    await mongoose.disconnect();
    await replica?.stop();
    if (backupDirectory)
    {
        await rm(backupDirectory, { recursive: true, force: true });
    }
});
describe('subscription and attendance business rules through REST + MongoDB transactions', () =>
{
    it('creates a student with an independent eight-credit subscription and invoice', async () =>
    {
        const f = await fixture();
        expect(await balance(f.subscription._id)).toBe(8);
        expect(await Student.countDocuments()).toBe(1);
        expect(await CreditTransaction.countDocuments({ type: 'initial' })).toBe(1);
        expect((await Invoice.findOne())?.outstandingAmount).toBe(80000);
        const views = (await agent.get('/api/subscriptions').expect(200)).body.data;
        expect(views[0].remainingCredits).toBe(8);
    });
    it('deducts one for present attendance', async () =>
    {
        const f = await fixture();
        const l = await lesson(f.enrollment._id);
        await attend(l.attendance[0]._id).expect(200);
        expect(await balance(f.subscription._id)).toBe(7);
    });
    it('does not deduct for an absence without deduction', async () =>
    {
        const f = await fixture();
        const l = await lesson(f.enrollment._id);
        await attend(l.attendance[0]._id, 'absent', false).expect(200);
        expect(await balance(f.subscription._id)).toBe(8);
    });
    it('deducts only with the teacher’s explicit absence decision', async () =>
    {
        const f = await fixture();
        const l = await lesson(f.enrollment._id);
        await attend(l.attendance[0]._id, 'absent').expect(422);
        await attend(l.attendance[0]._id, 'absent', true).expect(200);
        expect(await balance(f.subscription._id)).toBe(7);
    });
    it('creates one active makeup appointment and reschedules that same appointment', async () =>
    {
        const f = await fixture();
        const l = await lesson(f.enrollment._id);
        const aid = l.attendance[0]._id;
        await attend(aid, 'absent', false).expect(200);
        const input = { attendance: aid, startsAt: iso(3), endsAt: iso(3, 15) };
        const m = (await post('/makeup-lessons', input).expect(201)).body.data;
        await post('/makeup-lessons', input).expect(409);
        await patch(`/makeup-lessons/${m._id}`, { startsAt: iso(4), endsAt: iso(4, 15) }).expect(200);
        expect((await agent.get('/api/makeup-lessons').expect(200)).body.meta.total).toBe(1);
    });
    it.each([true, false])(
        'charges exactly once across absence and makeup when original deduction = %s',
        async (deducted) =>
        {
            const f = await fixture();
            const l = await lesson(f.enrollment._id);
            const aid = l.attendance[0]._id;
            await attend(aid, 'absent', deducted).expect(200);
            const m = (
                await post('/makeup-lessons', { attendance: aid, startsAt: iso(3), endsAt: iso(3, 15) })
                    .expect(201)
            ).body.data;
            await patch(`/sessions/${m._id}`, { status: 'completed' }).expect(200);
            const a = (await agent.get(`/api/attendance?session=${m._id}`).expect(200)).body.data[0];
            await attend(a._id).expect(200);
            expect(await balance(f.subscription._id)).toBe(7);
            expect((await Attendance.findById(a._id))?.deduct).toBe(!deducted);
        },
    );
    it('generates five unique group attendance records and keeps five independent balances', async () =>
    {
        const group = (
            await post('/groups', { name: 'المجموعة أ', subject: 'الرياضيات', capacity: 5 }).expect(201)
        ).body.data;
        const students = [];
        for (let i = 0; i < 5; i++)
        {
            students.push(await fixture(8, 'monthly', group._id, `طالب ${i}`));
        }
        const l = await lesson(students[0]!.enrollment._id, 2, group._id);
        expect(l.attendance).toHaveLength(5);
        const expected = new Map<string, number>();
        for (let i = 0; i < l.attendance.length; i++)
        {
            const a = l.attendance[i];
            const present = i !== 3;
            await attend(a._id, present ? 'present' : 'absent', present ? null : false).expect(200);
            expected.set(String(a.student._id), present ? 7 : 8);
        }
        for (const f of students)
        {
            expect(await balance(f.subscription._id)).toBe(expected.get(f.student._id));
        }
        const extra = (
            await post('/students', { fullName: 'طالب زائد', phone: '01011111111' }).expect(201)
        ).body.data;
        await post('/enrollments', { student: extra._id, group: group._id, subject: 'الرياضيات' }).expect(
            409,
        );
    });
    it('renews with a new period and preserves historical subscription and balance', async () =>
    {
        const f = await fixture();
        const l = await lesson(f.enrollment._id);
        await attend(l.attendance[0]._id).expect(200);
        await post(`/subscriptions/${f.subscription._id}/renew`,
        {
            enrollment: f.enrollment._id,
            type: 'monthly',
            quota: 10,
            startsAt: iso(1, 0, 11),
            endsAt: iso(30, 23, 11),
            price: 100000,
        }).expect(201);
        expect(await Subscription.countDocuments()).toBe(2);
        expect(await Invoice.countDocuments()).toBe(2);
        expect(await balance(f.subscription._id)).toBe(7);
        const renewed = await Subscription.findOne({ previousSubscription: f.subscription._id });
        expect(await balance(String(renewed!._id))).toBe(10);
    });
    it('includes group lessons in student filters and preserves independent expired eligibility', async () =>
    {
        const group = (
            await post('/groups', { name: 'مجموعة خاصة', subject: 'الرياضيات', capacity: 5 }).expect(201)
        ).body.data;
        const covered = await fixture(8, 'monthly', group._id);
        const student = (
            await post('/students', { fullName: 'اشتراك منتهٍ', phone: '01033333333' }).expect(201)
        ).body.data;
        const enrollment = (
            await post('/enrollments', { student: student._id, group: group._id, subject: 'الرياضيات' })
                .expect(201)
        ).body.data;
        await post('/subscriptions',
        {
            enrollment: enrollment._id,
            type: 'monthly',
            quota: 8,
            startsAt: iso(1, 0),
            endsAt: iso(1, 23),
            price: 80000,
        }).expect(201);
        const l = await lesson(covered.enrollment._id, 2, group._id);
        await attend(l.attendance.find((a: any) => a.student._id === student._id)._id).expect(409);
        await attend(l.attendance.find((a: any) => a.student._id === covered.student._id)._id).expect(
            200,
        );
        expect(await balance(covered.subscription._id)).toBe(7);
        expect(
            (await agent.get(`/api/sessions?student=${covered.student._id}`).expect(200)).body.meta.total,
        ).toBe(1);
        const report = (await agent.get(`/api/reports?student=${covered.student._id}`).expect(200)).body
            .data;
        expect(report.sessions).toHaveLength(1);
        expect(report.attendance).toHaveLength(1);
        expect(
            (await agent.get(`/api/attendance?group=${group._id}`).expect(200)).body.meta.total,
        ).toBe(2);
    });
    it('preserves Cairo wall-clock time across DST in weekly recurrences and treats free trials as free', async () =>
    {
        const f = await fixture();
        const result = await post('/sessions',
        {
            title: 'حصة متكررة',
            subject: 'الرياضيات',
            type: 'individual',
            enrollment: f.enrollment._id,
            startsAt: iso(23),
            endsAt: iso(23, 15),
            repeatWeeks: 3,
            trial: true,
            trialChargeable: false,
        }).expect(201);
        const lessons = result.body.data;
        expect(lessons).toHaveLength(3);
        const hours = lessons.map(
            (l: any) => DateTime.fromISO(l.startsAt).setZone('Africa/Cairo').hour,
        );
        expect(new Set(hours).size).toBe(1);
        expect(DateTime.fromISO(lessons[0].startsAt).setZone('Africa/Cairo').offset).not.toBe(
            DateTime.fromISO(lessons[2].startsAt).setZone('Africa/Cairo').offset,
        );
        await patch(`/sessions/${lessons[0]._id}`, { status: 'completed' }).expect(200);
        const a = await Attendance.findOne({ session: lessons[0]._id });
        await attend(String(a!._id)).expect(200);
        expect(await balance(f.subscription._id)).toBe(8);
    });
    it('carries credits only when enabled, recording transfer entries in both periods', async () =>
    {
        const f = await fixture();
        await AppSettings.updateOne({ owner }, { carryover: true });
        const result = await post(`/subscriptions/${f.subscription._id}/renew`,
        {
            enrollment: f.enrollment._id,
            type: 'monthly',
            quota: 8,
            startsAt: iso(1, 0, 11),
            endsAt: iso(30, 23, 11),
            price: 80000,
        }).expect(201);
        expect(await balance(f.subscription._id)).toBe(0);
        expect(await balance(result.body.data._id)).toBe(16);
        expect(await CreditTransaction.countDocuments({ type: 'adjustment' })).toBe(2);
    });
    it('records a partial payment, preserves credits, and accepts idempotent retries', async () =>
    {
        const f = await fixture();
        const invoice = await Invoice.findOne({ subscription: f.subscription._id });
        const input =
        {
            student: f.student._id,
            paymentDate: iso(1),
            amount: 30000,
            method: 'instapay',
            idempotencyKey: 'payment-test-001',
            allocations: [{ invoice: String(invoice!._id), amount: 30000 }],
        };
        await post('/payments', input).expect(201);
        await post('/payments', input).expect(201);
        const updated = await Invoice.findById(invoice!._id);
        expect(updated?.paidAmount).toBe(30000);
        expect(updated?.outstandingAmount).toBe(50000);
        expect(updated?.status).toBe('partial');
        expect(await Payment.countDocuments()).toBe(1);
        expect(await balance(f.subscription._id)).toBe(8);
    });
    it('allocates one installment to two invoices and rejects overpayment atomically', async () =>
    {
        const f = await fixture();
        const e = (
            await post('/enrollments', { student: f.student._id, subject: 'الفيزياء' }).expect(201)
        ).body.data;
        await post('/subscriptions',
        {
            enrollment: e._id,
            type: 'monthly',
            quota: 8,
            startsAt: iso(1, 0),
            endsAt: iso(31, 23),
            price: 40000,
        }).expect(201);
        const invoices = await Invoice.find({ student: f.student._id }).sort({ originalAmount: -1 });
        await post('/payments',
        {
            student: f.student._id,
            paymentDate: iso(1),
            amount: 50000,
            method: 'cash',
            idempotencyKey: 'multi-invoice-1',
            allocations: [
                { invoice: String(invoices[0]!._id), amount: 30000 },
                { invoice: String(invoices[1]!._id), amount: 20000 },
            ],
        }).expect(201);
        await post('/payments',
        {
            student: f.student._id,
            paymentDate: iso(1),
            amount: 80000,
            method: 'cash',
            idempotencyKey: 'multi-invoice-2',
            allocations: [
                { invoice: String(invoices[0]!._id), amount: 40000 },
                { invoice: String(invoices[1]!._id), amount: 40000 },
            ],
        }).expect(409);
        expect((await Invoice.findById(invoices[0]!._id))?.paidAmount).toBe(30000);
        expect(await Payment.countDocuments()).toBe(1);
    });
    it('cancels a lesson without consuming credits and reverses an existing deduction', async () =>
    {
        const f = await fixture();
        const l = await lesson(f.enrollment._id);
        await attend(l.attendance[0]._id).expect(200);
        await patch(`/sessions/${l.lesson._id}`, { status: 'cancelled' }).expect(200);
        expect(await balance(f.subscription._id)).toBe(8);
        expect(await CreditTransaction.countDocuments({ type: 'reversal' })).toBe(1);
        await attend(l.attendance[0]._id).expect(400);
    });
    it('does not double deduct duplicate or concurrent attendance submissions', async () =>
    {
        const f = await fixture();
        const l = await lesson(f.enrollment._id);
        const aid = l.attendance[0]._id;
        const results = await Promise.all([attend(aid), attend(aid)]);
        expect(results.map((r) => r.status)).toEqual([200, 200]);
        await attend(aid).expect(200);
        expect(await balance(f.subscription._id)).toBe(7);
        expect(await CreditTransaction.countDocuments({ type: 'deduction' })).toBe(1);
    });
    it('tracks unlimited term attendance without a quota limit', async () =>
    {
        const f = await fixture(null, 'term');
        for (const day of [2, 3])
        {
            const l = await lesson(f.enrollment._id, day);
            await attend(l.attendance[0]._id).expect(200);
        }
        const view = (await agent.get(`/api/subscriptions/${f.subscription._id}`).expect(200)).body
            .data;
        expect(view.remainingCredits).toBeNull();
        expect(view.consumedCredits).toBe(2);
    });
    it('requires explicit insufficient-credit override and rolls back rejected changes', async () =>
    {
        const f = await fixture(1);
        const first = await lesson(f.enrollment._id);
        await attend(first.attendance[0]._id).expect(200);
        const second = await lesson(f.enrollment._id, 3);
        const result = await attend(second.attendance[0]._id).expect(409);
        expect(result.body.error.code).toBe('INSUFFICIENT_CREDITS');
        expect(await balance(f.subscription._id)).toBe(0);
        expect((await Attendance.findById(second.attendance[0]._id))?.status).toBe('pending');
        await attend(second.attendance[0]._id, 'present', null, 0, true).expect(200);
        expect(await balance(f.subscription._id)).toBe(-1);
    });
    it('corrects attendance using reversal transactions and rejects stale conflicting updates', async () =>
    {
        const f = await fixture();
        const l = await lesson(f.enrollment._id);
        const aid = l.attendance[0]._id;
        await attend(aid).expect(200);
        await attend(aid, 'absent', false, 0).expect(409);
        await attend(aid, 'absent', false, 1).expect(200);
        expect(await balance(f.subscription._id)).toBe(8);
        expect(await CreditTransaction.countDocuments({ type: 'deduction' })).toBe(1);
        expect(await CreditTransaction.countDocuments({ type: 'reversal' })).toBe(1);
    });
    it('reconciles an already completed default makeup when the original absence decision changes', async () =>
    {
        const f = await fixture();
        const l = await lesson(f.enrollment._id);
        const aid = l.attendance[0]._id;
        await attend(aid, 'absent', true).expect(200);
        const m = (
            await post('/makeup-lessons', { attendance: aid, startsAt: iso(3), endsAt: iso(3, 15) }).expect(
                201,
            )
        ).body.data;
        await patch(`/sessions/${m._id}`, { status: 'completed' }).expect(200);
        const ma = await Attendance.findOne({ session: m._id });
        await attend(String(ma!._id)).expect(200);
        await attend(aid, 'absent', false, 1).expect(200);
        expect(await balance(f.subscription._id)).toBe(7);
        expect((await Attendance.findById(ma!._id))?.deduct).toBe(true);
    });
    it('prevents overlapping subscription periods and cross-tenant access', async () =>
    {
        const f = await fixture();
        await post('/subscriptions',
        {
            enrollment: f.enrollment._id,
            type: 'monthly',
            quota: 8,
            startsAt: iso(4),
            endsAt: iso(20),
            price: 10000,
        }).expect(409);
        const other = await User.create({ name: 'آخر', email: 'other@example.test', passwordHash: hash });
        const s = await Student.create({ owner: other._id, fullName: 'طالب خاص', phone: '01099999999' });
        await agent.get(`/api/students/${s._id}`).expect(404);
        expect((await agent.get('/api/students').expect(200)).body.meta.total).toBe(1);
    });
    it('creates real dashboard/report values, persists alerts, and exports formula-safe CSV', async () =>
    {
        const f = await fixture();
        await Student.updateOne({ _id: f.student._id }, { fullName: '=HYPERLINK("bad")' });
        const result = (await agent.get('/api/dashboard').expect(200)).body.data;
        expect(result.stats.totalStudents).toBe(1);
        expect(result.stats.outstanding).toBe(80000);
        expect(result.stats.monthlyRevenue).toBe(0);
        expect(await Notification.countDocuments({ active: true })).toBeGreaterThan(0);
        const r = (await agent.get('/api/reports').expect(200)).body.data;
        expect(r.summary.outstanding).toBe(80000);
        expect(r.subscriptions[0].remainingCredits).toBe(8);
        const output = await agent.get('/api/reports?export=invoices').expect(200);
        expect(output.headers['content-type']).toContain('text/csv');
        expect(output.text).toContain("'=HYPERLINK");
        expect(await AuditLog.countDocuments()).toBeGreaterThan(0);
    });
});
describe('authentication and HTTP boundaries', () =>
{
    it('does not invalidate a session when the database temporarily fails', async () =>
    {
        const failedQuery =
        {
            select: async () =>
            {
                throw new Error('Temporary database outage');
            },
        };
        const lookup = vi.spyOn(User, 'findById').mockReturnValueOnce(failedQuery as any);
        const log = vi.spyOn(console, 'error').mockImplementation(() =>
        {});
        try
        {
            const response = await agent.get('/api/auth/me').expect(500);
            expect(response.body.error.code).toBe('INTERNAL_ERROR');
            expect(response.headers['set-cookie']).toBeUndefined();
        }
        finally
        {
            lookup.mockRestore();
            log.mockRestore();
        }
        await agent.get('/api/auth/me').expect(200);
    });
    it('accepts a plain eight-character password for registration and password changes', async () =>
    {
        await post('/auth/register',
        {
            name: 'Easy Teacher',
            email: 'easy@example.test',
            password: 'abcdefgh',
        }).expect(201);
        await post('/auth/change-password', { currentPassword: 'abcdefgh', newPassword: '1234567' }).expect(
            422,
        );
        await post('/auth/change-password', { currentPassword: 'abcdefgh', newPassword: '12345678' }).expect(
            200,
        );
        await post('/auth/login', { email: 'easy@example.test', password: '12345678' }).expect(200);
    });
    it('lets a teacher create an isolated account and signs them in immediately', async () =>
    {
        const existing = await fixture();
        const result = await post('/auth/register',
        {
            name: '  New Teacher  ',
            email: 'New.Teacher@Example.Test',
            password: 'new-teacher-password-123',
        }).expect(201);
        expect(result.body.data).toMatchObject(
            { name: 'New Teacher', email: 'new.teacher@example.test', role: 'teacher' },
        );
        expect(result.body.data.passwordHash).toBeUndefined();
        expect(result.headers['set-cookie'][0]).toContain('HttpOnly');
        const teacher = await User.findById(result.body.data.id).select('+passwordHash');
        expect(await bcrypt.compare('new-teacher-password-123', teacher!.passwordHash)).toBe(true);
        expect((await AppSettings.findOne({ owner: teacher!._id }))?.businessName).toBe('FAMILO');
        await agent.get('/api/auth/me').expect(200);
        expect((await agent.get('/api/students').expect(200)).body.meta.total).toBe(0);
        await agent.get(`/api/students/${existing.student._id}`).expect(404);
        expect((await agent.get('/api/dashboard').expect(200)).body.data.stats.totalStudents).toBe(0);
        await post('/auth/logout', {}).expect(200);
        await post('/auth/login', { email: 'new.teacher@example.test', password: 'new-teacher-password-123' })
            .expect(200);
    });
    it('rejects duplicate registration, privileged fields and invalid passwords without partial accounts', async () =>
    {
        await post('/auth/register',
        {
            name: 'Duplicate',
            email: 'teacher@example.test',
            password: 'new-teacher-password-123',
        }).expect(409);
        expect(await User.countDocuments()).toBe(1);
        expect(await AppSettings.countDocuments()).toBe(1);
        await post('/auth/register',
        {
            name: 'Unsafe',
            email: 'unsafe@example.test',
            password: 'new-teacher-password-123',
            role: 'admin',
        }).expect(422);
        await post('/auth/register', { name: 'Weak', email: 'weak@example.test', password: 'short' }).expect(
            422,
        );
        await post('/auth/register', { name: 'Long', email: 'long@example.test', password: 'أ'.repeat(40) })
            .expect(400);
        expect(await User.countDocuments()).toBe(1);
    });
    it('protects public registration with the same origin checks', async () =>
    {
        await supertest(app).post('/api/auth/register').set('Origin', 'https://untrusted.test').set(
            'X-Requested-With',
            'Daftar',
        ).send({ name: 'Other', email: 'other@example.test', password: 'new-teacher-password-123' }).expect(
            403,
        );
        expect(await User.countDocuments()).toBe(1);
    });
    it('rejects unauthenticated requests, unknown fields, and cross-origin mutations', async () =>
    {
        await supertest(app).get('/api/students').expect(401);
        await agent
            .post('/api/students')
            .set('Origin', 'https://untrusted.test')
            .set('X-Requested-With', 'Daftar')
            .send({ fullName: 'اسم', phone: '01000' })
            .expect(403);
        await post('/students', { fullName: 'اسم', phone: '01000', owner: new mongoose.Types.ObjectId() })
            .expect(422);
        const me = (await agent.get('/api/auth/me').expect(200)).body.data;
        expect(me.passwordHash).toBeUndefined();
        expect(me.tokenVersion).toBeUndefined();
    });
    it('changes a password, invalidates all old cookies, and supports logout', async () =>
    {
        await post('/auth/change-password',
        {
            currentPassword: password,
            newPassword: 'changed-password-strong-123',
        }).expect(200);
        await agent.get('/api/auth/me').expect(401);
        await post('/auth/login', { email: 'teacher@example.test', password: 'changed-password-strong-123' })
            .expect(200);
        await post('/auth/logout', {}).expect(200);
        await agent.get('/api/auth/me').expect(401);
    });
});

describe('demo workspace provisioning', () =>
{
    it('creates useful isolated records, consistent balances and reusable demo login without resetting edits', async () =>
    {
        const real = await fixture();
        const credentials = { email: 'demo@example.test', password: 'demo-test-password-123' };
        const result = await seedDemoWorkspace(credentials);
        expect(result).toMatchObject(
            { created: true, students: 12, groups: 2, subscriptions: 13, invoices: 13 },
        );
        expect(result.lessons).toBeGreaterThanOrEqual(20);
        expect(result.payments).toBeGreaterThanOrEqual(10);
        const demoOwner = result.userId;
        for (const group of await Group.find({ owner: demoOwner }))
        {
            expect(await Enrollment.countDocuments({ owner: demoOwner, group: group._id, status: 'active' }))
                .toBe(5);
        }
        const views = await subscriptionViews(demoOwner, await Subscription.find({ owner: demoOwner }));
        expect(views.some(sub => sub.remainingCredits === null && sub.consumedCredits === 3)).toBe(true);
        expect(views.some(sub => sub.effectiveStatus === 'active' && sub.remainingCredits === 2)).toBe(true);
        expect(views.some(sub => sub.effectiveStatus === 'expired')).toBe(true);
        expect(views.some(sub => sub.previousSubscription)).toBe(true);
        const invoices = await Invoice.find({ owner: demoOwner });
        const payments = await Payment.find({ owner: demoOwner });
        expect(invoices.some(invoice => invoice.status === 'paid')).toBe(true);
        expect(invoices.some(invoice => invoice.status === 'partial')).toBe(true);
        expect(invoices.some(invoice => invoice.status === 'unpaid')).toBe(true);
        expect(invoices.reduce((sum, invoice) => sum + invoice.paidAmount, 0)).toBe(
            payments.reduce((sum, payment) => sum + payment.amount, 0),
        );
        for (
            const lesson of await Session.find(
                { owner: demoOwner, makeupOf: { $exists: true }, status: 'completed' },
            )
        )
        {
            const original = await Attendance.findById(lesson.makeupOf);
            const makeupAttendance = await Attendance.findOne({ owner: demoOwner, session: lesson._id });
            expect(Number(original!.deduct) + Number(makeupAttendance!.deduct)).toBe(1);
        }
        const demoStudent = await Student.findOne({ owner: demoOwner });
        await Student.updateOne({ _id: demoStudent!._id },
        {
            $set: { notes: 'My demo edits are preserved.' },
        });
        const repeated = await seedDemoWorkspace(credentials);
        expect(repeated).toEqual({ ...result, created: false });
        expect((await Student.findById(demoStudent!._id))?.notes).toBe('My demo edits are preserved.');
        expect(await Student.countDocuments({ owner })).toBe(1);
        expect((await Student.findById(real.student._id))?.fullName).toBe(real.student.fullName);
        await post('/auth/login', credentials).expect(200);
        expect((await agent.get('/api/students').expect(200)).body.meta.total).toBe(12);
        await agent.get(`/api/students/${real.student._id}`).expect(404);
    });
    it('refuses to populate an existing non-demo teacher account', async () =>
    {
        await expect(seedDemoWorkspace({ email: 'teacher@example.test', password })).rejects.toMatchObject(
            { status: 409 },
        );
        expect(await User.countDocuments()).toBe(1);
        expect(await Student.countDocuments()).toBe(0);
        expect(await Group.countDocuments()).toBe(0);
    });
    it('adds useful notebook examples only once to the demo account and preserves teacher workspaces', async () =>
    {
        const result = await seedDemoWorkspace({ email: 'notebook-demo@example.test', password });
        await seedDemoNotebooks(result.userId);
        expect(await Group.countDocuments({ owner: result.userId, notebook: { $exists: true } })).toBe(2);
        expect(await Session.countDocuments({ owner: result.userId, notebook: true })).toBe(10);
        const invoices = await Invoice.countDocuments({ owner: result.userId });
        await seedDemoNotebooks(result.userId);
        expect(await Session.countDocuments({ owner: result.userId, notebook: true })).toBe(10);
        expect(await Invoice.countDocuments({ owner: result.userId })).toBe(invoices);
        expect(await Session.countDocuments({ owner })).toBe(0);
        await expect(seedDemoNotebooks(owner)).rejects.toMatchObject({ status: 409 });
    });
    async function notebook(
        kind = 'group',
        rules: Record<string, unknown> = { mode: 'lessons', quota: 2, price: 40000 },
    )
    {
        const result = await post('/notebooks',
        {
            kind,
            name: 'دفتر الرياضيات',
            subject: 'الرياضيات',
            rules,
            students: kind === 'group'
                ? [{ fullName: 'أحمد' }, { fullName: 'مريم' }]
                : [{ fullName: 'أحمد' }],
            requestKey: crypto.randomUUID(),
        }).expect(201);
        const path = `/notebooks/${result.body.data.kind}/${result.body.data._id}`;
        const data = (await agent.get(`/api${path}`).expect(200)).body.data;
        return { path, data };
    }
    function notebookMark(data: any, day: number, extra: Record<string, unknown> = {})
    {
        return (
            {
                startsAt: iso(day),
                status: 'completed',
                requestKey: crypto.randomUUID(),
                rows: data.members.map((m: any) => ({ enrollment: m._id, status: 'present' })),
                ...extra,
            }
        );
    }
    it('invoices each notebook student after their own lesson count; postponement and linked makeup never double-charge', async () =>
    {
        const { path, data } = await notebook();
        const first = notebookMark(data, 1);
        await post(`${path}/lessons`, first).expect(201);
        await post(`${path}/lessons`, first).expect(201);
        expect(await Session.countDocuments({ owner })).toBe(1);
        expect(await Invoice.countDocuments({ owner })).toBe(0);
        const postponed =
            (await post(`${path}/lessons`, notebookMark(data, 2, { status: 'postponed' })).expect(201)).body
                .data;
        expect(await Invoice.countDocuments({ owner })).toBe(0);
        const rows = data.members.map((m: any, i: number) => (
            { enrollment: m._id, status: i === 0 ? 'present' : 'absent' }
        ));
        const makeup =
            (await post(`${path}/lessons`, notebookMark(data, 3, { replaces: postponed._id, rows })).expect(
                201,
            )).body.data;
        expect(await Invoice.countDocuments({ owner })).toBe(1);
        await post(`${path}/lessons`, notebookMark(data, 4, { replaces: postponed._id })).expect(409);
        await post(`${path}/lessons`, notebookMark(data, 4, { replaces: makeup._id })).expect(201);
        const details = (await agent.get(`/api${path}`).expect(200)).body.data;
        expect(details.members.map((m: any) => m.cycle.consumedCredits)).toEqual([2, 2]);
        expect(await Invoice.countDocuments({ owner })).toBe(2);
        expect(details.members.map((m: any) => m.outstanding)).toEqual([40000, 40000]);
        const next = (await post(`${path}/lessons`, notebookMark(data, 5, { rows })).expect(201)).body.data;
        const renewed = (await agent.get(`/api${path}`).expect(200)).body.data;
        expect(renewed.members[0].cycle.consumedCredits).toBe(1);
        expect(renewed.members[0].cycle.quota).toBe(2);
        await post(`${path}/lessons/${next._id}/undo`, {}).expect(200);
        expect((await agent.get(`/api${path}`).expect(200)).body.data.members[0].cycle.consumedCredits).toBe(
            0,
        );
    });
    it('undo restores an unpaid cycle and reactivates its invoice only when the count is reached again', async () =>
    {
        const { path, data } = await notebook('individual');
        await post(`${path}/lessons`, notebookMark(data, 1)).expect(201);
        const lesson = (await post(`${path}/lessons`, notebookMark(data, 2)).expect(201)).body.data;
        await post(`${path}/lessons/${lesson._id}/undo`, {}).expect(200);
        const invoice = await Invoice.findOne({ owner });
        expect(invoice!.status).toBe('void');
        expect(invoice!.outstandingAmount).toBe(0);
        expect((await agent.get(`/api${path}`).expect(200)).body.data.members[0].cycle.consumedCredits).toBe(
            1,
        );
        await post(`${path}/lessons`, notebookMark(data, 3)).expect(201);
        expect(await Invoice.countDocuments({ owner })).toBe(1);
        expect((await Invoice.findOne({ owner }))!.outstandingAmount).toBe(40000);
    });
    it('partial notebook payments preserve the remainder and prevent undo of a paid cycle', async () =>
    {
        const { path, data } = await notebook('individual');
        await post(`${path}/lessons`, notebookMark(data, 1)).expect(201);
        const lesson = (await post(`${path}/lessons`, notebookMark(data, 2)).expect(201)).body.data;
        const invoice = await Invoice.findOne({ owner });
        await post('/payments',
        {
            student: String(invoice!.student),
            paymentDate: iso(3),
            amount: 15000,
            method: 'cash',
            idempotencyKey: crypto.randomUUID(),
            allocations: [{ invoice: String(invoice!._id), amount: 15000 }],
        }).expect(201);
        await post(`${path}/lessons/${lesson._id}/undo`, {}).expect(409);
        const details = (await agent.get(`/api${path}`).expect(200)).body.data;
        expect(details.members[0].outstanding).toBe(25000);
        expect(details.members[0].cycle.consumedCredits).toBe(2);
    });
    it('keeps billing rules frozen inside an open cycle and applies changes to the next cycle', async () =>
    {
        const { path, data } = await notebook('individual');
        await post(`${path}/lessons`, notebookMark(data, 1)).expect(201);
        await put(`${path}/rules`, { mode: 'lessons', quota: 3, price: 60000 }).expect(200);
        await post(`${path}/lessons`, notebookMark(data, 2)).expect(201);
        expect((await Invoice.findOne({ owner }))!.finalAmount).toBe(40000);
        await post(`${path}/lessons`, notebookMark(data, 3)).expect(201);
        const details = (await agent.get(`/api${path}`).expect(200)).body.data;
        expect(details.members[0].cycle.quota).toBe(3);
        expect(details.members[0].cycle.price).toBe(60000);
    });
    it('term notebooks have unlimited lessons, one invoice due at term end, and can start a new term', async () =>
    {
        const { path, data } = await notebook('individual',
        {
            mode: 'term',
            price: 120000,
            termName: 'الترم الأول',
            termEndsAt: iso(10),
        });
        await post(`${path}/lessons`, notebookMark(data, 1)).expect(201);
        await post(`${path}/lessons`, notebookMark(data, 2)).expect(201);
        const invoice = await Invoice.findOne({ owner });
        expect(invoice!.dueDate.toISOString()).toBe(iso(10));
        expect(await Invoice.countDocuments({ owner })).toBe(1);
        expect((await agent.get(`/api${path}`).expect(200)).body.data.members[0].cycle.quota).toBeNull();
        await put(`${path}/rules`,
        {
            mode: 'term',
            price: 140000,
            termName: 'الترم الثاني',
            termEndsAt: iso(30),
        }).expect(200);
        await post(`${path}/lessons`, notebookMark(data, 20)).expect(201);
        expect(await Invoice.countDocuments({ owner })).toBe(2);
    });
    it('notebook APIs reject foreign tenants, duplicate students and altered retries while allowing future completion', async () =>
    {
        const { path, data } = await notebook('individual');
        const mark = notebookMark(data, 1);
        await post(`${path}/lessons`, mark).expect(201);
        await post(`${path}/lessons`, { ...mark, notes: 'different request' }).expect(409);
        await post(`${path}/lessons`, notebookMark(data, 2, { rows: [...mark.rows, ...mark.rows] })).expect(
            400,
        );
        await post(
            `${path}/lessons`,
            notebookMark(data, 3, { startsAt: new Date(Date.now() + 86400000).toISOString() }),
        ).expect(201);
        await post('/auth/register',
        {
            name: 'Other Teacher',
            email: 'notebook-other@example.test',
            password,
        }).expect(201);
        await agent.get(`/api${path}`).expect(404);
        await post(`${path}/lessons`, notebookMark(data, 2)).expect(404);
        expect((await agent.get('/api/notebooks').expect(200)).body.data.books).toHaveLength(0);
    });
    it('concurrent saves and repeated makeups preserve the count across cycles', async () =>
    {
        const { path, data } = await notebook('individual', { mode: 'lessons', quota: 4, price: 40000 });
        const first = (await post(`${path}/lessons`, notebookMark(data, 1)).expect(201)).body.data;
        const absentRows = data.members.map((m: any) => ({ enrollment: m._id, status: 'absent' }));
        const missedMakeup =
            (await post(`${path}/lessons`, notebookMark(data, 2, { replaces: first._id, rows: absentRows }))
                .expect(201)).body.data;
        await post(`${path}/lessons`, notebookMark(data, 3, { replaces: missedMakeup._id })).expect(201);
        expect((await agent.get(`/api${path}`).expect(200)).body.data.members[0].cycle.consumedCredits).toBe(
            1,
        );
        const mark = notebookMark(data, 4);
        await Promise.all([
            post(`${path}/lessons`, mark).expect(201),
            post(`${path}/lessons`, mark).expect(201),
        ]);
        expect((await agent.get(`/api${path}`).expect(200)).body.data.members[0].cycle.consumedCredits).toBe(
            2,
        );
        expect(await Session.countDocuments({ owner })).toBe(4);
    });
    it('scheduled group attendance updates the same lesson atomically and counts only present students once', async () =>
    {
        const { path, data } = await notebook();
        const input =
        {
            kind: 'group',
            book: data._id,
            startsAt: iso(4),
            duration: 90,
            repeatWeeks: 2,
            requestKey: crypto.randomUUID(),
        };
        const created = (await post('/notebook-schedule', input).expect(201)).body.data;
        await post('/notebook-schedule', input).expect(201);
        expect(await Session.countDocuments({ owner })).toBe(2);
        expect(await Attendance.countDocuments({ owner })).toBe(0);
        expect(await Subscription.countDocuments({ owner })).toBe(0);
        const day = (await agent.get('/api/notebook-schedule?day=2026-10-04').expect(200)).body.data;
        expect(day).toHaveLength(1);
        expect(day[0].group.name).toBe('دفتر الرياضيات');
        const rows = data.members.map((m: any, i: number) => (
            { enrollment: m._id, status: i === 0 ? 'present' : 'absent' }
        ));
        const attendance = notebookMark(data, 4, { rows, scheduleId: created[0]._id });
        await Promise.all([
            post(`${path}/lessons`, attendance).expect(201),
            post(`${path}/lessons`, attendance).expect(201),
        ]);
        expect(await Session.countDocuments({ owner })).toBe(2);
        expect(await Attendance.countDocuments({ owner })).toBe(2);
        expect((await Session.findById(created[0]._id))!.endsAt.toISOString()).toBe(
            iso(4, 15).replace('15:00', '15:30'),
        );
        const book = (await agent.get(`/api${path}`).expect(200)).body.data;
        expect(book.members[0].cycle.consumedCredits).toBe(1);
        expect(book.members[1].cycle).toBeUndefined();
        await post(`${path}/lessons`, { ...attendance, requestKey: crypto.randomUUID() }).expect(409);
        // A newer future appointment must not prevent correcting the latest completed lesson.
        await post(`${path}/lessons/${created[0]._id}/undo`, {}).expect(200);
        expect((await agent.get(`/api${path}`).expect(200)).body.data.members[0].cycle.consumedCredits).toBe(
            0,
        );
    });
    it('scheduled individual attendance completes the existing appointment and creates its due invoice', async () =>
    {
        const { path, data } = await notebook('individual', { mode: 'lessons', quota: 1, price: 30000 });
        const appointment =
            (await post('/notebook-schedule',
            {
                kind: 'individual',
                book: data._id,
                startsAt: iso(4),
                duration: 45,
                repeatWeeks: 1,
                requestKey: crypto.randomUUID(),
            }).expect(201)).body.data[0];
        await post(`${path}/lessons`, notebookMark(data, 4, { scheduleId: appointment._id })).expect(201);
        expect(await Session.countDocuments({ owner })).toBe(1);
        expect((await Invoice.findOne({ owner }))!.outstandingAmount).toBe(30000);
        await post('/auth/register',
        {
            name: 'Schedule outsider',
            email: 'schedule-outsider@example.test',
            password,
        }).expect(201);
        expect((await agent.get('/api/notebook-schedule?day=2026-10-04').expect(200)).body.data).toHaveLength(
            0,
        );
        await post('/notebook-schedule',
        {
            kind: 'individual',
            book: data._id,
            startsAt: iso(4),
            requestKey: crypto.randomUUID(),
        }).expect(404);
    });
    it('edits a recurring schedule from the selected lesson without changing completed lessons or financial records', async () =>
    {
        const { path, data } = await notebook();
        const series =
            (await post('/notebook-schedule',
            {
                kind: 'group',
                book: data._id,
                startsAt: iso(4),
                duration: 60,
                repeatWeeks: 3,
                requestKey: crypto.randomUUID(),
            }).expect(201)).body.data;
        await post(`${path}/lessons`, notebookMark(data, 4, { scheduleId: series[0]._id })).expect(201);
        const credits = await CreditTransaction.countDocuments({ owner });
        const edit =
        {
            kind: 'group',
            book: data._id,
            startsAt: iso(12, 16),
            duration: 90,
            scope: 'following',
            expectedRevision: 0,
            notes: 'موعد جديد',
        };
        const changed = (await patch(`/notebook-schedule/${series[1]._id}`, edit).expect(200)).body.data;
        expect(changed).toHaveLength(2);
        expect(changed[0].startsAt).toBe(iso(12, 16));
        expect(changed[1].startsAt).toBe(iso(19, 16));
        expect((await Session.findById(series[0]._id))!.startsAt.toISOString()).toBe(iso(4));
        expect(await Attendance.countDocuments({ owner })).toBe(2);
        expect(await CreditTransaction.countDocuments({ owner })).toBe(credits);
        expect(await Invoice.countDocuments({ owner })).toBe(0);
        await patch(`/notebook-schedule/${series[1]._id}`, edit).expect(409);
        await patch(`/notebook-schedule/${series[0]._id}`, edit).expect(409);
    });
    it('can move just one scheduled appointment to a different student notebook and isolates edits by owner', async () =>
    {
        const group = await notebook();
        const individual = await notebook('individual');
        const series =
            (await post('/notebook-schedule',
            {
                kind: 'group',
                book: group.data._id,
                startsAt: iso(4),
                duration: 60,
                repeatWeeks: 2,
                requestKey: crypto.randomUUID(),
            }).expect(201)).body.data;
        const edit =
        {
            kind: 'individual',
            book: individual.data._id,
            startsAt: iso(5),
            duration: 45,
            scope: 'single',
            expectedRevision: 0,
        };
        await patch(`/notebook-schedule/${series[0]._id}`, edit).expect(200);
        const moved = await Session.findById(series[0]._id);
        expect(moved!.group).toBeUndefined();
        expect(String(moved!.enrollment)).toBe(individual.data._id);
        expect((await Session.findById(series[1]._id))!.startsAt.toISOString()).toBe(iso(11));
        expect(await Attendance.countDocuments({ owner })).toBe(0);
        await post('/auth/register', { name: 'Edit outsider', email: 'edit-outsider@example.test', password })
            .expect(201);
        await patch(`/notebook-schedule/${series[1]._id}`, edit).expect(404);
    });
    it('serves bounded day, Saturday-based week and month schedules in the teacher timezone', async () =>
    {
        const { data } = await notebook();
        await post('/notebook-schedule',
        {
            kind: 'group',
            book: data._id,
            startsAt: iso(4),
            duration: 60,
            repeatWeeks: 3,
            requestKey: crypto.randomUUID(),
        }).expect(201);
        expect((await agent.get('/api/notebook-schedule?day=2026-10-08&view=week').expect(200)).body.data)
            .toHaveLength(1);
        expect((await agent.get('/api/notebook-schedule?day=2026-10-04&view=day').expect(200)).body.data)
            .toHaveLength(1);
        expect((await agent.get('/api/notebook-schedule?day=2026-10-08&view=month').expect(200)).body.data)
            .toHaveLength(3);
        expect((await agent.get('/api/notebook-schedule?day=2026-11-01&view=month').expect(200)).body.data)
            .toHaveLength(0);
        await agent.get('/api/notebook-schedule?day=2026-02-30&view=month').expect(400);
        await agent.get('/api/notebook-schedule?day=2026-10-01&view=year').expect(422);
    });
    it('preserves local wall-clock times when shifting a recurring series across daylight saving', async () =>
    {
        const { data } = await notebook();
        const start = DateTime.fromISO('2026-10-22T17:00', { zone: 'Africa/Cairo' });
        const series =
            (await post('/notebook-schedule',
            {
                kind: 'group',
                book: data._id,
                startsAt: start.toUTC().toISO(),
                duration: 60,
                repeatWeeks: 3,
                requestKey: crypto.randomUUID(),
            }).expect(201)).body.data;
        const desired = DateTime.fromISO('2026-10-29T19:00', { zone: 'Africa/Cairo' });
        const shifted =
            (await patch(`/notebook-schedule/${series[0]._id}`,
            {
                kind: 'group',
                book: data._id,
                startsAt: desired.toUTC().toISO(),
                duration: 90,
                scope: 'following',
                expectedRevision: 0,
            }).expect(200)).body.data;
        expect(shifted.map((s: any) => DateTime.fromISO(s.startsAt).setZone('Africa/Cairo').hour)).toEqual([
            19,
            19,
            19,
        ]);
        expect(
            shifted.map((s: any) => (new Date(s.endsAt).getTime() - new Date(s.startsAt).getTime()) / 60000),
        ).toEqual([90, 90, 90]);
    });
    it('books three weekly weekdays together, without charges, and safely replays after attendance', async () =>
    {
        const { path, data } = await notebook();
        const plan =
        {
            startsOn: '2026-10-03',
            weeks: 2,
            requestKey: crypto.randomUUID(),
            slots: [0, 2, 4].map(weekday => (
                { kind: 'group', book: data._id, weekday, time: '17:00', duration: 60 }
            )),
        };
        const response = await post('/weekly-planner', plan).expect(201);
        expect(response.body.data).toHaveLength(6);
        expect(await Attendance.countDocuments({ owner })).toBe(0);
        expect(await CreditTransaction.countDocuments({ owner })).toBe(0);
        expect(await Invoice.countDocuments({ owner })).toBe(0);
        const first = response.body.data[0];
        await post(
            `${path}/lessons`,
            notebookMark(data, 3, { startsAt: first.startsAt, scheduleId: first._id }),
        ).expect(201);
        await post('/weekly-planner', plan).expect(201);
        expect(await Session.countDocuments({ owner })).toBe(6);
        expect(await Attendance.countDocuments({ owner })).toBe(2);
        await post('/weekly-planner', { ...plan, weeks: 3 }).expect(409);
    });
    it('rolls back the whole weekly plan when a later recurrence overlaps an existing appointment', async () =>
    {
        const { data } = await notebook();
        const start = DateTime.fromISO('2026-10-12T17:00', { zone: 'Africa/Cairo' }).toUTC().toISO();
        await post('/notebook-schedule',
        {
            kind: 'group',
            book: data._id,
            startsAt: start,
            duration: 60,
            requestKey: crypto.randomUUID(),
        }).expect(201);
        const slots = [0, 2, 4].map(weekday => (
            { kind: 'group', book: data._id, weekday, time: '17:00', duration: 60 }
        ));
        await post('/weekly-planner',
        {
            startsOn: '2026-10-03',
            weeks: 2,
            slots,
            requestKey: crypto.randomUUID(),
        }).expect(409);
        expect(await Session.countDocuments({ owner })).toBe(1);
        expect(await Attendance.countDocuments({ owner })).toBe(0);
    });
    it('rejects overlapping draft slots and foreign notebooks without leaving partial schedules', async () =>
    {
        const { data } = await notebook();
        const slot = { kind: 'group', book: data._id, weekday: 0, time: '17:00', duration: 60 };
        await post('/weekly-planner',
        {
            startsOn: '2026-10-03',
            weeks: 1,
            slots: [slot, { ...slot, time: '17:30' }],
            requestKey: crypto.randomUUID(),
        }).expect(409);
        expect(await Session.countDocuments({ owner })).toBe(0);
        await post('/auth/register',
        {
            name: 'Planner outsider',
            email: 'planner-outsider@example.test',
            password,
        }).expect(201);
        await post('/weekly-planner',
        {
            startsOn: '2026-10-03',
            weeks: 1,
            slots: [slot],
            requestKey: crypto.randomUUID(),
        }).expect(404);
        expect(await Session.countDocuments()).toBe(0);
    });
    it('keeps weekly slots at the chosen local time across daylight-saving changes', async () =>
    {
        const { data } = await notebook('individual');
        const plan =
        {
            startsOn: '2026-10-24',
            weeks: 3,
            requestKey: crypto.randomUUID(),
            slots: [{ kind: 'individual', book: data._id, weekday: 0, time: '17:30', duration: 45 }],
        };
        const records = (await post('/weekly-planner', plan).expect(201)).body.data;
        expect(
            records.map((s: any) => DateTime.fromISO(s.startsAt).setZone('Africa/Cairo').toFormat('HH:mm')),
        ).toEqual(['17:30', '17:30', '17:30']);
        expect(
            records.map((s: any) => (new Date(s.endsAt).getTime() - new Date(s.startsAt).getTime()) / 60000),
        ).toEqual([45, 45, 45]);
    });
    it('prevents overlap in single schedules and edits, including future repeats, without partial writes', async () =>
    {
        const { data } = await notebook('individual');
        const base =
        {
            kind: 'individual',
            book: data._id,
            startsAt: iso(1),
            duration: 60,
            repeatWeeks: 2,
            requestKey: crypto.randomUUID(),
        };
        const created = (await post('/notebook-schedule', base).expect(201)).body.data;
        await post('/notebook-schedule', { ...base, startsAt: iso(8), requestKey: crypto.randomUUID() })
            .expect(409);
        expect(await Session.countDocuments({ owner })).toBe(2);
        await post('/notebook-schedule',
        {
            ...base,
            startsAt: iso(2),
            repeatWeeks: 1,
            requestKey: crypto.randomUUID(),
        }).expect(201);
        await patch(`/notebook-schedule/${created[0]._id}`,
        {
            kind: 'individual',
            book: data._id,
            startsAt: iso(2),
            duration: 60,
            expectedRevision: 0,
            scope: 'following',
        }).expect(409);
        expect((await Session.findById(created[0]._id))!.startsAt.toISOString()).toBe(iso(1));
        await patch(`/notebook-schedule/${created[0]._id}`,
        {
            kind: 'individual',
            book: data._id,
            startsAt: iso(1, 15),
            duration: 60,
            expectedRevision: 0,
        }).expect(200);
    });
    it('postpones a scheduled lesson, links its makeup and cancels future recurrence without charging', async () =>
    {
        const { data, path } = await notebook('individual');
        const lessons =
            (await post('/notebook-schedule',
            {
                kind: 'individual',
                book: data._id,
                startsAt: iso(1),
                duration: 60,
                repeatWeeks: 3,
                requestKey: crypto.randomUUID(),
            }).expect(201)).body.data;
        await post(`/notebook-schedule/${lessons[0]._id}/status`,
        {
            status: 'postponed',
            expectedRevision: 0,
            reason: 'تأجيل لظرف طارئ',
        }).expect(200);
        const makeup =
            (await post('/notebook-schedule',
            {
                kind: 'individual',
                book: data._id,
                startsAt: iso(2),
                duration: 60,
                replaces: lessons[0]._id,
                requestKey: crypto.randomUUID(),
            }).expect(201)).body.data[0];
        await post(`${path}/lessons`, notebookMark(data, 2, { scheduleId: makeup._id })).expect(201);
        expect((await Session.findById(makeup._id))!.replaces.toString()).toBe(lessons[0]._id);
        expect(await Attendance.countDocuments({ owner, deduct: true })).toBe(1);
        await post(`/notebook-schedule/${lessons[1]._id}/status`,
        {
            status: 'cancelled',
            scope: 'following',
            expectedRevision: 0,
            reason: 'إيقاف المواعيد',
        }).expect(200);
        expect(await Session.countDocuments({ owner, status: 'cancelled' })).toBe(2);
        expect(await Invoice.countDocuments({ owner })).toBe(0);
    });
    it('adds an existing student to a second group without duplicating their profile or allowing duplicate membership', async () =>
    {
        const a = await notebook();
        const b = await notebook();
        const student = a.data.members[0].student._id;
        const count = await Student.countDocuments({ owner });
        await post(`${b.path}/students`, { student }).expect(201);
        await post(`${b.path}/students`, { student }).expect(409);
        expect(await Student.countDocuments({ owner })).toBe(count);
        const other = await User.create(
            { name: 'other', email: 'existing-other@example.test', passwordHash: hash },
        );
        const foreign = await Student.create({ owner: other._id, fullName: 'Foreign' });
        await post(`${b.path}/students`, { student: String(foreign._id) }).expect(404);
    });
    it('reverses a receipt once, restores invoice balances and excludes it from revenue while retaining the original', async () =>
    {
        const f = await fixture();
        const invoice = await Invoice.findOne({ owner });
        const payment =
            (await post('/payments',
            {
                student: f.student._id,
                amount: 30000,
                paymentDate: iso(3),
                method: 'cash',
                reference: '',
                notes: '',
                allocations: [{ invoice: String(invoice!._id), amount: 30000 }],
                idempotencyKey: crypto.randomUUID(),
            }).expect(201)).body.data;
        const input = { reason: 'دفعة سجلت بالخطأ', idempotencyKey: crypto.randomUUID() };
        await post(`/payments/${payment._id}/reverse`, input).expect(200);
        await post(`/payments/${payment._id}/reverse`, input).expect(200);
        await post(`/payments/${payment._id}/reverse`, { ...input, idempotencyKey: crypto.randomUUID() })
            .expect(409);
        const updated = await Invoice.findById(invoice!._id);
        expect(updated!.paidAmount).toBe(0);
        expect(updated!.outstandingAmount).toBe(80000);
        expect((await Payment.findById(payment._id))!.amount).toBe(30000);
        expect((await agent.get('/api/reports').expect(200)).body.data.summary.revenue).toBe(0);
    });
    it('corrects an older paid attendance and fills its retained paid cycle without charging twice', async () =>
    {
        const { data, path } = await notebook('individual');
        await post(`${path}/lessons`, notebookMark(data, 1)).expect(201);
        await post(`${path}/lessons`, notebookMark(data, 2)).expect(201);
        const invoice = await Invoice.findOne({ owner });
        const payment =
            (await post('/payments',
            {
                student: data.members[0].student._id,
                amount: 40000,
                paymentDate: iso(3),
                method: 'cash',
                reference: '',
                notes: '',
                allocations: [{ invoice: String(invoice!._id), amount: 40000 }],
                idempotencyKey: crypto.randomUUID(),
            }).expect(201)).body.data;
        await post(`${path}/lessons`, notebookMark(data, 4)).expect(201);
        const first = await Attendance.findOne({ owner }).sort({ createdAt: 1 });
        const correction =
        {
            status: 'absent',
            expectedVersion: 0,
            reason: 'الطالب كان غائباً',
            idempotencyKey: crypto.randomUUID(),
        };
        await post(`/attendance/${first!._id}/correct`, correction).expect(200);
        await post(`/attendance/${first!._id}/correct`, correction).expect(200);
        expect((await Invoice.findById(invoice!._id))!.paidAmount).toBe(40000);
        expect((await Invoice.findById(invoice!._id))!.collectionPaused).toBe(true);
        await post(`${path}/lessons`, notebookMark(data, 5)).expect(201);
        expect(await Invoice.countDocuments({ owner })).toBe(1);
        expect((await Invoice.findById(invoice!._id))!.collectionPaused).toBe(false);
        expect((await Invoice.findById(invoice!._id))!.outstandingAmount).toBe(0);
        expect((await Subscription.findById(invoice!.subscription))!.cycleClosed).toBe(true);
        expect(await balance(String(invoice!.subscription))).toBe(0);
        expect((await Payment.findById(payment._id))!.amount).toBe(40000);
    });
    it('voids an unpaid incomplete cycle after correction and reactivates it on completion', async () =>
    {
        const { data, path } = await notebook('individual');
        await post(`${path}/lessons`, notebookMark(data, 1)).expect(201);
        await post(`${path}/lessons`, notebookMark(data, 2)).expect(201);
        const first = await Attendance.findOne({ owner }).sort({ createdAt: 1 });
        const invoice = await Invoice.findOne({ owner });
        await post(`/attendance/${first!._id}/correct`,
        {
            status: 'absent',
            expectedVersion: 0,
            reason: 'تصحيح الحضور',
            idempotencyKey: crypto.randomUUID(),
        }).expect(200);
        expect((await Invoice.findById(invoice!._id))!.status).toBe('void');
        await post(`/attendance/${first!._id}/correct`,
        {
            status: 'present',
            expectedVersion: 0,
            reason: 'نسخة قديمة',
            idempotencyKey: crypto.randomUUID(),
        }).expect(409);
        await post(`/attendance/${first!._id}/correct`,
        {
            status: 'present',
            expectedVersion: 1,
            reason: 'حضر الطالب فعلاً',
            idempotencyKey: crypto.randomUUID(),
        }).expect(200);
        expect((await Invoice.findById(invoice!._id))!.outstandingAmount).toBe(40000);
        expect(await balance(String(invoice!.subscription))).toBe(0);
    });
    it('moves a makeup charge back to its original attendance without double counting', async () =>
    {
        const { data, path } = await notebook('individual', { mode: 'lessons', quota: 1, price: 40000 });
        const original = (await post(
            `${path}/lessons`,
            notebookMark(data, 1, { rows: [{ enrollment: data.members[0]._id, status: 'absent' }] }),
        ).expect(201)).body.data;
        await post(`${path}/lessons`, notebookMark(data, 2, { replaces: original._id })).expect(201);
        const invoice = await Invoice.findOne({ owner });
        await post('/payments',
        {
            student: data.members[0].student._id,
            amount: 40000,
            paymentDate: iso(3),
            method: 'cash',
            reference: '',
            notes: '',
            allocations: [{ invoice: String(invoice!._id), amount: 40000 }],
            idempotencyKey: crypto.randomUUID(),
        }).expect(201);
        const row = await Attendance.findOne({ owner, session: original._id });
        await post(`/attendance/${row!._id}/correct`,
        {
            status: 'present',
            expectedVersion: 0,
            reason: 'حضر الأصل أيضاً',
            idempotencyKey: crypto.randomUUID(),
        }).expect(200);
        expect(await Attendance.countDocuments({ owner, deduct: true })).toBe(1);
        expect((await Attendance.findById(row!._id))!.deduct).toBe(true);
        expect(await balance(String((await Subscription.findOne({ owner }))!._id))).toBe(0);
        const unchanged = await Invoice.findById(invoice!._id);
        expect(unchanged!.dueDate).toEqual(invoice!.dueDate);
        expect(unchanged!.paidAmount).toBe(40000);
    });
    it('builds Arabic and English parent messages with dates, postponements and makeup, without money or private notes', async () =>
    {
        const { data, path } = await notebook('individual');
        await post(`${path}/lessons`, notebookMark(data, 1, { notes: 'PRIVATE INTERNAL NOTE' })).expect(201);
        const original =
            (await post(`${path}/lessons`, notebookMark(data, 2, { status: 'postponed' })).expect(201)).body
                .data;
        await post(`${path}/lessons`, notebookMark(data, 3, { replaces: original._id })).expect(201);
        const student = data.members[0].student._id;
        const message = (await agent.get(
            `/api/students/${student}/attendance-summary?from=2026-10-01&to=2026-10-31&language=ar`,
        ).expect(200)).body.data;
        expect(message.count).toBe(3);
        expect(message.text).toContain('حصة مؤجلة');
        expect(message.text).toContain('حصة تعويضية');
        expect(message.text).toContain('01/10/2026');
        expect(message.text).not.toMatch(/40000|٤٠٠|PRIVATE|ريال|سداد|مستحق/);
        const sub = await Subscription.findOne({ owner });
        const english =
            (await agent.get(`/api/students/${student}/attendance-summary?cycle=${sub!._id}&language=en`)
                .expect(200)).body.data;
        expect(english.text).toContain('Makeup lesson');
        expect(english.text).not.toMatch(/payment|SAR|40000/i);
        await agent.get(`/api/students/${student}/attendance-summary?from=2026-10-31&to=2026-10-01`).expect(
            400,
        );
    });
    it('exports and restores a complete workspace, creates recovery copies and rejects foreign or broken backups', async () =>
    {
        const { data, path } = await notebook('individual');
        await post(`${path}/lessons`, notebookMark(data, 1)).expect(201);
        const snapshot = (await agent.get('/api/backups/export').expect(200)).body.data;
        expect(JSON.stringify(snapshot)).not.toMatch(/passwordHash|tokenVersion/);
        await runDailyBackups();
        await runDailyBackups();
        const list = (await agent.get('/api/backups').expect(200)).body.data;
        expect(list).toHaveLength(1);
        await agent.get(`/api/backups/file/${list[0].name}`).expect(200);
        await post('/students', { fullName: 'After backup', phone: '01012345678' }).expect(201);
        await post('/backups/preview', snapshot).expect(200);
        await post('/backups/restore', { snapshot, confirmation: 'RESTORE' }).expect(200);
        expect(await Student.countDocuments({ owner })).toBe(1);
        expect(await Attendance.countDocuments({ owner, deduct: true })).toBe(1);
        expect(await AuditLog.countDocuments({ owner, action: 'backup.restore' })).toBe(1);
        await post('/backups/preview', { ...snapshot, owner: new mongoose.Types.ObjectId().toString() })
            .expect(400);
        snapshot.collections.Attendance[0].student = new mongoose.Types.ObjectId().toString();
        await post('/backups/preview', snapshot).expect(400);
    });
    it('accepts a short student name and omitted or blank optional contact details', async () =>
    {
        const student = (await post('/students', { fullName: 'عمر' }).expect(201)).body.data;
        expect(student.phone).toBe('');
        expect(new Date(student.registrationDate).getTime()).toBeGreaterThan(0);
        const updated =
            (await put(`/students/${student._id}`,
            {
                fullName: 'عمر',
                phone: '',
                guardianPhone: '',
                email: '',
            }).expect(200)).body.data;
        expect(updated.fullName).toBe('عمر');
        expect(updated.phone).toBe('');
    });
    it('records future and out-of-order attendance and retains a stable progress receipt on retry', async () =>
    {
        const { data, path } = await notebook('individual');
        const future = new Date(Date.now() + 3 * 86400000).toISOString();
        const scheduled =
            (await post('/notebook-schedule',
            {
                kind: 'individual',
                book: data._id,
                startsAt: future,
                duration: 60,
                requestKey: crypto.randomUUID(),
            }).expect(201)).body.data[0];
        const input = notebookMark(data, 1, { startsAt: future, scheduleId: scheduled._id });
        const first = (await post(`${path}/lessons`, input).expect(201)).body.data;
        expect(first.attendanceReceipt.students[0]).toMatchObject(
            { completed: 1, quota: 2, remaining: 1, counted: true },
        );
        const earlier = new Date(Date.now() + 2 * 86400000).toISOString();
        const second =
            (await post(`${path}/lessons`, notebookMark(data, 1, { startsAt: earlier })).expect(201)).body
                .data;
        expect(second.attendanceReceipt.students[0]).toMatchObject(
            { completed: 2, remaining: 0, cycleClosed: true },
        );
        const replay = (await post(`${path}/lessons`, input).expect(201)).body.data;
        expect(replay.attendanceReceipt).toEqual(first.attendanceReceipt);
        expect(await Session.countDocuments({ owner })).toBe(2);
        const invoice = await Invoice.findOne({ owner });
        expect(invoice!.dueDate.getTime()).toBeLessThanOrEqual(Date.now());
        expect((await Subscription.findById(invoice!.subscription))!.startsAt.toISOString()).toBe(earlier);
        const message = (await agent.get(
            `/api/students/${data.members[0].student._id}/attendance-summary?cycle=${invoice!.subscription}`,
        ).expect(200)).body.data;
        expect(message.count).toBe(2);
    });
    it('returns each group student’s real progress, including absence and an already-counted makeup', async () =>
    {
        const { data, path } = await notebook();
        await post(`${path}/lessons`, notebookMark(data, 1)).expect(201);
        const original = (await post(
            `${path}/lessons`,
            notebookMark(data, 2,
            {
                rows: data.members.map((m: any, i: number) => (
                    { enrollment: m._id, status: i === 1 ? 'absent' : 'present' }
                )),
            }),
        ).expect(201)).body.data;
        expect(original.attendanceReceipt.students.find((r: any) => r.name === 'أحمد')).toMatchObject(
            { completed: 2, remaining: 0, status: 'present' },
        );
        expect(original.attendanceReceipt.students.find((r: any) => r.name === 'مريم')).toMatchObject(
            { completed: 1, remaining: 1, status: 'absent', counted: false },
        );
        const makeup =
            (await post(`${path}/lessons`, notebookMark(data, 3, { replaces: original._id })).expect(201))
                .body.data;
        expect(makeup.attendanceReceipt.students.find((r: any) => r.name === 'أحمد')).toMatchObject(
            { completed: 2, counted: false },
        );
        expect(makeup.attendanceReceipt.students.find((r: any) => r.name === 'مريم')).toMatchObject(
            { completed: 2, counted: true },
        );
    });
    it('creates a small separate teacher demo only once and preserves existing workspaces', async () =>
    {
        const result = await seedSimpleDemo('simple-integration@example.test', password);
        expect(result.created).toBe(true);
        expect((await User.findById(result.owner))!.role).toBe('teacher');
        expect(await Student.countDocuments({ owner: result.owner })).toBe(3);
        expect(await Group.countDocuments({ owner: result.owner })).toBe(1);
        expect(await Session.countDocuments({ owner: result.owner, status: 'scheduled' })).toBe(3);
        expect(await Invoice.countDocuments({ owner: result.owner })).toBe(0);
        const books: any = await notebookDataForDemo(result.owner);
        expect(
            books.books.flatMap((b: any) => b.members).map((
                m: any,
            ) => [m.student.fullName, m.cycle.consumedCredits]).sort(),
        ).toEqual([['آدم', 1], ['عمر', 2], ['ليلى', 1]].sort());
        await Student.create({ owner: result.owner, fullName: 'Teacher added student' });
        expect((await seedSimpleDemo('simple-integration@example.test', password)).created).toBe(false);
        expect(await Student.countDocuments({ owner: result.owner })).toBe(4);
        expect(await Student.countDocuments({ owner })).toBe(0);
        await expect(seedSimpleDemo('teacher@example.test', password)).rejects.toMatchObject({ status: 409 });
    });
    it('keeps a ninety-minute lesson with several subjects as one attendance and one credit', async () =>
    {
        const { data, path } = await notebook('individual');
        const result = (await post(
            `${path}/lessons`,
            notebookMark(data, 1, { subjects: ['رياضيات', 'علوم', 'إنجليزي'], duration: 90 }),
        ).expect(201)).body.data;
        expect(result.subjects).toEqual(['رياضيات', 'علوم', 'إنجليزي']);
        expect(new Date(result.endsAt).getTime() - new Date(result.startsAt).getTime()).toBe(90 * 60000);
        expect(result.attendanceReceipt.students[0].completed).toBe(1);
        expect(await Attendance.countDocuments({ owner, deduct: true })).toBe(1);
        const report = (await agent.get('/api/reports').expect(200)).body.data;
        expect(report.summary.completed).toBe(1);
        expect(report.summary.teachingHours).toBe(1.5);
        await post(`${path}/lessons`, notebookMark(data, 2, { subjects: ['رياضيات', 'رياضيات'] })).expect(
            422,
        );
    });
    it('postpones and books the replacement atomically, preserving materials and duration without counting attendance', async () =>
    {
        const { data, path } = await notebook('individual');
        const original =
            (await post('/notebook-schedule',
            {
                kind: 'individual',
                book: data._id,
                startsAt: iso(1),
                duration: 90,
                subjects: ['رياضيات', 'علوم'],
                requestKey: crypto.randomUUID(),
            }).expect(201)).body.data[0];
        await post(`/notebook-schedule/${original._id}/status`,
        {
            status: 'postponed',
            expectedRevision: 0,
            rescheduledAt: iso(2),
        }).expect(200);
        const replacement = await Session.findOne({ owner, replaces: original._id });
        expect(replacement!.subjects).toEqual(['رياضيات', 'علوم']);
        expect(replacement!.endsAt - replacement!.startsAt).toBe(90 * 60000);
        expect((await Session.findById(original._id))!.status).toBe('postponed');
        expect(await Attendance.countDocuments({ owner, deduct: true })).toBe(0);
        expect(await Invoice.countDocuments({ owner })).toBe(0);
        const saved =
            (await post(`${path}/lessons`, notebookMark(data, 2, { scheduleId: String(replacement!._id) }))
                .expect(201)).body.data;
        expect(saved.replaces).toBe(original._id);
        expect(saved.attendanceReceipt.students[0].completed).toBe(1);
    });
    it('rolls back the entire postponed series when any replacement date conflicts', async () =>
    {
        const a = await notebook('individual');
        const b = await notebook('individual');
        const series =
            (await post('/notebook-schedule',
            {
                kind: 'individual',
                book: a.data._id,
                startsAt: iso(1),
                duration: 60,
                repeatWeeks: 3,
                requestKey: crypto.randomUUID(),
            }).expect(201)).body.data;
        await post('/notebook-schedule',
        {
            kind: 'individual',
            book: b.data._id,
            startsAt: iso(9),
            duration: 60,
            requestKey: crypto.randomUUID(),
        }).expect(201);
        await post(`/notebook-schedule/${series[0]._id}/status`,
        {
            status: 'postponed',
            scope: 'following',
            expectedRevision: 0,
            rescheduledAt: iso(2),
        }).expect(409);
        expect(await Session.countDocuments({ owner })).toBe(4);
        expect(await Session.countDocuments({ owner, status: 'postponed' })).toBe(0);
        expect(await Attendance.countDocuments({ owner })).toBe(0);
        await post(`/notebook-schedule/${series[0]._id}/status`,
        {
            status: 'postponed',
            scope: 'following',
            expectedRevision: 0,
            rescheduledAt: iso(3),
        }).expect(200);
        expect(await Session.countDocuments({ owner, status: 'postponed' })).toBe(3);
        expect(await Session.countDocuments({ owner, replaces: { $exists: true }, status: 'scheduled' }))
            .toBe(3);
    });
    it('persists multiple subjects in weekly planning and rejects an altered retry', async () =>
    {
        const { data } = await notebook('individual');
        const plan =
        {
            startsOn: '2026-10-03',
            weeks: 2,
            requestKey: crypto.randomUUID(),
            slots: [
                {
                    kind: 'individual',
                    book: data._id,
                    weekday: 0,
                    time: '16:00',
                    duration: 90,
                    subjects: ['رياضيات', 'علوم'],
                },
            ],
        };
        const saved = (await post('/weekly-planner', plan).expect(201)).body.data;
        expect(saved.every((lesson: any) => lesson.subjects.join(',') === 'رياضيات,علوم')).toBe(true);
        await post('/weekly-planner', { ...plan, slots: [{ ...plan.slots[0], subjects: ['إنجليزي'] }] })
            .expect(409);
        expect(await Session.countDocuments({ owner })).toBe(2);
    });
    it('filters revenue by invoice allocations within a group and compares the matching preceding period', async () =>
    {
        async function createGroup(name: string, student?: string)
        {
            const result =
                (await post('/notebooks',
                {
                    kind: 'group',
                    name,
                    subject: name,
                    rules: { mode: 'lessons', quota: 1, price: 15000 },
                    students: student ? [{ student }] : [{ fullName: 'عمر' }],
                    requestKey: crypto.randomUUID(),
                }).expect(201)).body.data;
            const path = `/notebooks/group/${result._id}`;
            return { path, data: (await agent.get(`/api${path}`).expect(200)).body.data };
        }
        const a = await createGroup('الرياضيات');
        const studentId = a.data.members[0].student._id;
        const b = await createGroup('العلوم', studentId);
        await post(
            `${a.path}/lessons`,
            notebookMark(a.data, 1, { subjects: ['رياضيات', 'إنجليزي'], duration: 90 }),
        ).expect(201);
        const invoiceA = await Invoice.findOne({ owner });
        await post(`${b.path}/lessons`, notebookMark(b.data, 2)).expect(201);
        const invoiceB = await Invoice.findOne({ owner, _id: { $ne: invoiceA!._id } });
        await post('/payments',
        {
            student: studentId,
            amount: 30000,
            paymentDate: iso(5),
            method: 'cash',
            reference: '',
            notes: '',
            allocations: [{ invoice: String(invoiceA!._id), amount: 15000 },
            {
                invoice: String(invoiceB!._id),
                amount: 15000,
            }],
            idempotencyKey: crypto.randomUUID(),
        }).expect(201);
        await post(`${a.path}/lessons`, notebookMark(a.data, 29, { startsAt: iso(29, 14, 9) })).expect(201);
        const previous = await Invoice.findOne({ owner, _id: { $nin: [invoiceA!._id, invoiceB!._id] } });
        await post('/payments',
        {
            student: studentId,
            amount: 5000,
            paymentDate: iso(30, 14, 9),
            method: 'cash',
            reference: '',
            notes: '',
            allocations: [{ invoice: String(previous!._id), amount: 5000 }],
            idempotencyKey: crypto.randomUUID(),
        }).expect(201);
        const query = `/api/reports?group=${a.data._id}&from=${iso(1, 0)}&to=${iso(31, 23)}`;
        const report = (await agent.get(query).expect(200)).body.data;
        expect(report.summary.revenue).toBe(15000);
        expect(report.summary.previousRevenue).toBe(5000);
        expect(report.summary.revenueChange).toBe(200);
        expect(report.summary.outstanding).toBe(10000);
        expect(report.summary.completed).toBe(1);
        expect(report.summary.teachingHours).toBe(1.5);
        expect(report.summary.attendanceRate).toBe(100);
        const exported = (await agent.get(`${query}&export=payments&language=en`).expect(200)).text;
        expect(exported).toContain('Student');
        expect(exported).toContain('150');
        expect(exported).not.toContain(String(invoiceA!._id));
    });
    it('uses Saudi Arabia time for newly created teacher workspaces', async () =>
    {
        await post('/auth/register', { name: 'مدرس جديد', email: 'saudi-timezone@example.test', password })
            .expect(201);
        expect((await agent.get('/api/settings').expect(200)).body.data.timezone).toBe('Asia/Riyadh');
    });
});

describe('optional group details and direct student scheduling', () =>
{
    it('allows a group name alone, inherits multiple subjects and enforces only an explicit capacity', async () =>
    {
        const group = (await post('/groups', { name: 'مجموعة مرنة' }).expect(201)).body.data;
        expect(group).toMatchObject({ subject: '', subjects: [], capacity: null });
        const students = [];
        for (const fullName of ['عمر', 'ليلى'])
        {
            const student = (await post('/students', { fullName }).expect(201)).body.data;
            students.push(student);
            await post('/enrollments', { student: student._id, group: group._id }).expect(201);
        }
        await put('/groups/' + group._id, { name: group.name, subjects: ['رياضيات', 'علوم'], capacity: null })
            .expect(200);
        await put('/groups/' + group._id, { name: group.name, subjects: ['رياضيات', 'علوم'], capacity: 1 })
            .expect(400);
        await put('/groups/' + group._id, { name: group.name, subjects: ['رياضيات', 'علوم'], capacity: 2 })
            .expect(200);
        await post('/groups', { name: 'غير صالح', capacity: 0 }).expect(422);
        await post('/groups', { name: 'مكرر', subjects: ['رياضيات', 'رياضيات'] }).expect(422);
        await put('/groups/' + group._id, { name: group.name, subjects: ['رياضيات', 'علوم'] }).expect(200);
        const third = (await post('/students', { fullName: 'آدم' }).expect(201)).body.data;
        const enrollment =
            (await post('/enrollments', { student: third._id, group: group._id }).expect(201)).body.data;
        expect(enrollment.subjects).toEqual(['رياضيات', 'علوم']);
        expect(enrollment.subject).toBe('رياضيات، علوم');
    });
    it('creates a group and mixed new/existing memberships atomically with safe concurrent retries and no charges', async () =>
    {
        const existing = (await post('/students', { fullName: 'عمر' }).expect(201)).body.data;
        const input =
        {
            name: 'مجموعة بطلابها',
            subjects: ['رياضيات', 'علوم'],
            capacity: 3,
            students: [{ student: existing._id }, { fullName: 'ليلى' }],
            requestKey: crypto.randomUUID(),
        };
        const responses = await Promise.all([post('/groups', input), post('/groups', input)]);
        expect(responses.map(response => response.status)).toEqual([201, 201]);
        expect(responses[0].body.data._id).toBe(responses[1].body.data._id);
        const group = responses[0].body.data;
        const enrollments = await Enrollment.find({ owner, group: group._id });
        expect(enrollments).toHaveLength(2);
        expect(enrollments.map(enrollment => String(enrollment.student))).toContain(existing._id);
        expect(enrollments.every(enrollment => enrollment.subjects.join(',') === 'رياضيات,علوم')).toBe(true);
        expect(await Group.countDocuments({ owner })).toBe(1);
        expect(await Student.countDocuments({ owner })).toBe(2);
        for (const model of [Session, Attendance, Subscription, Invoice, CreditTransaction])
        {
            expect(await model.countDocuments({ owner })).toBe(0);
        }
        await post('/groups', { ...input, name: 'تغير الاسم' }).expect(409);
        expect(await Group.countDocuments({ owner })).toBe(1);
    });
    it('rolls back group/student creation for foreign, inactive, duplicate or over-capacity membership', async () =>
    {
        const existing = (await post('/students', { fullName: 'طالب مسجل' }).expect(201)).body.data;
        const foreignOwner = await User.create(
            { name: 'معلم آخر', email: 'group-other@example.test', passwordHash: hash },
        );
        const foreign = await Student.create({ owner: foreignOwner._id, fullName: 'طالب خاص' });
        const base = { name: 'لا تحفظ جزئيًا', requestKey: crypto.randomUUID() };
        await post('/groups',
        {
            ...base,
            students: [{ fullName: 'طالب لن يحفظ' }, { student: String(foreign._id) }],
        }).expect(404);
        await post('/groups',
        {
            ...base,
            capacity: 1,
            students: [{ student: existing._id }, { fullName: 'طالب آخر' }],
        }).expect(409);
        await post('/groups', { ...base, students: [{ student: existing._id }, { student: existing._id }] })
            .expect(409);
        await Student.updateOne({ _id: existing._id }, { status: 'inactive' });
        await post('/groups',
        {
            ...base,
            students: [{ fullName: 'طالب لن يحفظ' }, { student: existing._id }],
        }).expect(400);
        expect(await Group.countDocuments({ owner })).toBe(0);
        expect(await Enrollment.countDocuments({ owner })).toBe(0);
        expect(await Student.countDocuments({ owner })).toBe(1);
    });
    it('keeps group membership, late joiners, lesson cycles and collection consistent', async () =>
    {
        const group =
            (await post('/groups',
            {
                name: 'مجموعة دورة',
                students: [{ fullName: 'عمر' }, { fullName: 'ليلى' }],
                requestKey: crypto.randomUUID(),
            }).expect(201)).body.data;
        const path = `/notebooks/group/${group._id}`;
        await put(`${path}/rules`, { mode: 'lessons', quota: 2, price: 15000 }).expect(200);
        let detail = (await agent.get('/api' + path).expect(200)).body.data;
        await post(`${path}/lessons`,
        {
            startsAt: iso(2),
            status: 'completed',
            rows: detail.members.map((member: any) => ({ enrollment: member._id, status: 'present' })),
            requestKey: crypto.randomUUID(),
        }).expect(201);
        expect(await Invoice.countDocuments({ owner })).toBe(0);
        const late = (await post(`${path}/students`, { fullName: 'آدم' }).expect(201)).body.data;
        detail = (await agent.get('/api' + path).expect(200)).body.data;
        expect(detail.members.find((member: any) => member._id === late._id).cycle).toBeFalsy();
        await post(`${path}/students`, { student: String(late.student) }).expect(409);
        await post(`${path}/lessons`,
        {
            startsAt: iso(3),
            status: 'completed',
            rows: detail.members.map((member: any) => (
                { enrollment: member._id, status: member.student.fullName === 'ليلى' ? 'absent' : 'present' }
            )),
            requestKey: crypto.randomUUID(),
        }).expect(201);
        detail = (await agent.get('/api' + path).expect(200)).body.data;
        expect(detail.members.find((member: any) => member.student.fullName === 'عمر').outstanding).toBe(
            15000,
        );
        expect(detail.members.find((member: any) => member.student.fullName === 'ليلى').cycle.consumedCredits)
            .toBe(1);
        expect(detail.members.find((member: any) => member._id === late._id).cycle.consumedCredits).toBe(1);
        expect(await Attendance.countDocuments({ owner, enrollment: late._id })).toBe(1);
        const invoice = await Invoice.findOne({ owner });
        expect(await Invoice.countDocuments({ owner })).toBe(1);
        await post('/payments',
        {
            student: String(invoice!.student),
            amount: 15000,
            paymentDate: iso(3),
            method: 'cash',
            allocations: [{ invoice: String(invoice!._id), amount: 15000 }],
            idempotencyKey: crypto.randomUUID(),
        }).expect(201);
        expect((await Invoice.findById(invoice!._id))!.outstandingAmount).toBe(0);
        await put(`/groups/${group._id}`, { name: group.name, status: 'inactive' }).expect(200);
        await post(`${path}/students`, { fullName: 'طالب جديد' }).expect(400);
        expect(await Student.countDocuments({ owner })).toBe(3);
    });
    it('books an existing student without a subject, preserves identity, and counts attendance once', async () =>
    {
        const student = (await post('/students', { fullName: 'طالب جديد' }).expect(201)).body.data;
        const created =
            (await post('/notebooks',
            {
                kind: 'individual',
                name: student.fullName,
                students: [{ student: student._id }],
                rules: { mode: 'lessons', quota: 3, price: 15000 },
                requestKey: crypto.randomUUID(),
            }).expect(201)).body.data;
        const slots =
            (await post('/weekly-planner',
            {
                startsOn: '2026-11-07',
                weeks: 1,
                requestKey: crypto.randomUUID(),
                slots: [0, 2].map(weekday => (
                    {
                        kind: 'individual',
                        book: created._id,
                        weekday,
                        time: '16:00',
                        duration: 90,
                        subjects: [],
                    }
                )),
            }).expect(201)).body.data;
        expect(slots).toHaveLength(2);
        expect(slots[0].subject).toBe('');
        expect(await Student.countDocuments({ owner })).toBe(1);
        expect(await Enrollment.countDocuments({ owner, student: student._id })).toBe(1);
        expect(await Subscription.countDocuments({ owner })).toBe(0);
        const detail = (await agent.get('/api/notebooks/individual/' + created._id).expect(200)).body.data;
        await post('/notebooks/individual/' + created._id + '/lessons',
        {
            startsAt: slots[0].startsAt,
            status: 'completed',
            scheduleId: slots[0]._id,
            rows: [{ enrollment: detail.members[0]._id, status: 'present' }],
            requestKey: crypto.randomUUID(),
        }).expect(201);
        const after = (await agent.get('/api/notebooks/individual/' + created._id).expect(200)).body.data;
        expect(after.members[0].cycle.consumedCredits).toBe(1);
        expect(await Invoice.countDocuments({ owner })).toBe(0);
    });
});
