import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) =>
{
    if (error instanceof ZodError)
    {
        res
            .status(422)
            .json(
                {
                    success: false,
                    error:
                    {
                        code: 'VALIDATION_ERROR',
                        message: 'راجع البيانات المدخلة',
                        details: error.flatten(),
                    },
                },
            );
        return;
    }
    if (error instanceof AppError)
    {
        res
            .status(error.status)
            .json(
                {
                    success: false,
                    error: { code: error.code, message: error.message, details: error.details },
                },
            );
        return;
    }
    if (error?.code === 11000)
    {
        res
            .status(409)
            .json({ success: false, error: { code: 'DUPLICATE', message: 'هذا السجل موجود بالفعل' } });
        return;
    }
    if (error?.name === 'CastError')
    {
        res
            .status(400)
            .json({ success: false, error: { code: 'INVALID_ID', message: 'معرّف غير صالح' } });
        return;
    }
    if (error?.type === 'entity.parse.failed')
    {
        res
            .status(400)
            .json({ success: false, error: { code: 'INVALID_JSON', message: 'صيغة JSON غير صالحة' } });
        return;
    }
    console.error(env.NODE_ENV === 'production' ? { name: error?.name, code: error?.code } : error);
    res
        .status(500)
        .json(
            { success: false, error: { code: 'INTERNAL_ERROR', message: 'تعذر إتمام العملية. حاول مجدداً.' } },
        );
};
