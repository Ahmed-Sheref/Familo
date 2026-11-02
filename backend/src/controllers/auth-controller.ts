import bcrypt from 'bcrypt';
import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { AppSettings } from '../models/teacher-settings.model.js';
import { User } from '../models/user.model.js';
import { AppError, assert } from '../utils/errors.js';
import { sessionCookie } from '../utils/session-cookie.js';
import { transaction } from '../utils/transaction.js';
function sendSession(req: Request, res: Response, user: any, status = 200)
{
    const token = jwt.sign({ version: user.tokenVersion }, env.JWT_SECRET,
    {
        subject: String(user._id),
        expiresIn: '12h',
        issuer: 'daftar',
        audience: 'daftar-web',
        algorithm: 'HS256',
    });
    const cookie = sessionCookie(req);
    return res.status(status).cookie(cookie.name, token, { ...cookie.options, maxAge: 12 * 3600000 }).json(
        { success: true, data: { id: user._id, name: user.name, email: user.email, role: user.role } },
    );
}

export async function register(req: Request, res: Response)
{
    const input = z.object(
        {
            name: z.string().trim().min(2, 'اكتب اسمك بالكامل').max(100),
            email: z.string().trim().email('أدخل بريداً إلكترونياً صالحاً').toLowerCase(),
            password: z.string().min(8, 'كلمة المرور تحتاج 8 أحرف على الأقل').max(72),
        },
    ).strict().parse(req.body);
    assert(Buffer.byteLength(input.password, 'utf8') <= 72, 'كلمة المرور تتجاوز 72 بايت');
    const passwordHash = await bcrypt.hash(input.password, 12);
    try
    {
        const user = await transaction(async session =>
        {
            const [teacher] = await User.create([
                { name: input.name, email: input.email, passwordHash, role: 'teacher' },
            ], { session });
            await AppSettings.create([{ owner: teacher._id, businessName: 'FAMILO' }], { session });
            return teacher;
        });
        sendSession(req, res, user, 201);
    }
    catch (error)
    {
        if ((error as { code?: number; }).code === 11000)
        {
            throw new AppError(409, 'هذا البريد مسجل بالفعل. سجّل الدخول إلى حسابك.', 'EMAIL_EXISTS');
        }
        throw error;
    }
}
export async function login(req: Request, res: Response)
{
    const input = z
        .object(
            {
                email: z
                    .string()
                    .trim()
                    .email()
                    .transform((s) => s.toLowerCase()),
                password: z.string().min(1).max(200),
            },
        )
        .strict()
        .parse(req.body);
    const user = await User.findOne({ email: input.email }).select('+passwordHash +tokenVersion');
    // Always run bcrypt to avoid exposing whether an account exists through timing.
    const fallback = '$2b$12$kZ4iV2A3mHxuYq4E9E8F9u1GbI3WgJuy3bI7F2BnM1V8em1C6F.K2';
    const valid = await bcrypt.compare(input.password, user?.passwordHash ?? fallback);
    assert(user && valid, 'البريد الإلكتروني أو كلمة المرور غير صحيحة', 401);
    sendSession(req, res, user);
}
export async function logout(req: Request, res: Response)
{
    await User.updateOne({ _id: req.user.id }, { $inc: { tokenVersion: 1 } });
    const cookie = sessionCookie(req);
    res.clearCookie(cookie.name, cookie.options).json({ success: true, data: null });
}
export async function changePassword(req: Request, res: Response)
{
    const input = z
        .object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(8).max(72) })
        .strict()
        .parse(req.body);
    assert(Buffer.byteLength(input.newPassword, 'utf8') <= 72, 'كلمة المرور تتجاوز 72 بايت');
    const user = await User.findById(req.user.id).select('+passwordHash +tokenVersion');
    assert(
        user && (await bcrypt.compare(input.currentPassword, user.passwordHash)),
        'كلمة المرور الحالية غير صحيحة',
        400,
    );
    user.passwordHash = await bcrypt.hash(input.newPassword, 12);
    user.tokenVersion++;
    await user.save();
    const cookie = sessionCookie(req);
    res.clearCookie(cookie.name, cookie.options).json({ success: true, data: null });
}
