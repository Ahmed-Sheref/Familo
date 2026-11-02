import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/user.model.js';
import { AppError } from '../utils/errors.js';
import { isAllowedFrontendOrigin } from '../utils/origin.js';
import { sessionCookie } from '../utils/session-cookie.js';
declare global
{
    namespace Express
    {
        interface Request
        {
            user: { id: string; name: string; email: string; role: string; };
        }
    }
}
export async function authenticate(req: Request, _res: Response, next: NextFunction)
{
    try
    {
        const token = req.cookies?.[sessionCookie(req).name];
        if (!token)
        {
            throw new AppError(401, 'سجل الدخول للمتابعة');
        }
        let payload: jwt.JwtPayload;
        try
        {
            payload = jwt.verify(token, env.JWT_SECRET,
            {
                algorithms: ['HS256'],
                issuer: 'daftar',
                audience: 'daftar-web',
            }) as jwt.JwtPayload;
        }
        catch
        {
            throw new AppError(401, 'جلسة غير صالحة');
        }
        const user = await User.findById(payload.sub).select('+tokenVersion');
        if (!user || user.tokenVersion !== payload.version)
        {
            throw new AppError(401, 'انتهت الجلسة، سجل الدخول مجدداً');
        }
        req.user = { id: String(user._id), name: user.name, email: user.email, role: user.role };
        next();
    }
    catch (error)
    {
        // A temporary database/network error must not sign the teacher out.
        next(error);
    }
}
export function protectOrigin(req: Request, _res: Response, next: NextFunction)
{
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method))
    {
        return next();
    }
    if (!isAllowedFrontendOrigin(req.get('origin')) || req.get('x-requested-with') !== 'Daftar')
    {
        return next(new AppError(403, 'مصدر الطلب غير مسموح'));
    }
    next();
}
