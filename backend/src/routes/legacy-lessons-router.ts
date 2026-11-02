import { Router } from 'express';
import { z } from 'zod';
import { Session } from '../models/lesson-session.model.js';
import { recordAttendance, updateSession } from '../services/attendance.service.js';
import { createMakeup, createSessions } from '../services/sessions.js';
import { owned } from '../services/workspace-access.js';
import { AppError } from '../utils/errors.js';
import * as v from '../validators/request-schemas.js';

export const legacyLessonsRouter = Router();

legacyLessonsRouter.post('/sessions', async (req, res) =>
{
    res
        .status(201)
        .json({ success: true, data: await createSessions(req.user.id, v.sessionSchema.parse(req.body)) });
});

const sessionUpdate = z
    .object(
        {
            status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
            title: z.string().trim().min(1).max(200).optional(),
            notes: z.string().max(5000).optional(),
            startsAt: z.string().datetime({ offset: true }).optional(),
            endsAt: z.string().datetime({ offset: true }).optional(),
        },
    )
    .strict()
    .refine((v) => Object.keys(v).length > 0, 'أدخل تغييراً');

legacyLessonsRouter.patch('/sessions/:id', async (req, res) =>
{
    res.json(
        {
            success: true,
            data: await updateSession(
                req.user.id,
                v.id.parse(req.params.id),
                sessionUpdate.parse(req.body),
            ),
        },
    );
});

legacyLessonsRouter.put('/attendance/:id', async (req, res) =>
{
    res.json(
        {
            success: true,
            data: await recordAttendance(
                req.user.id,
                v.id.parse(req.params.id),
                v.attendanceSchema.parse(req.body),
            ),
        },
    );
});

legacyLessonsRouter.post('/makeup-lessons', async (req, res) =>
{
    res
        .status(201)
        .json({ success: true, data: await createMakeup(req.user.id, v.makeupSchema.parse(req.body)) });
});

legacyLessonsRouter.patch('/makeup-lessons/:id', async (req, res) =>
{
    const lesson = await owned(
        Session,
        req.user.id,
        v.id.parse(req.params.id),
    );
    if (!lesson.makeupOf)
    {
        throw new AppError(400, 'ليست حصة تعويضية');
    }
    res.json(
        {
            success: true,
            data: await updateSession(req.user.id, String(lesson._id), sessionUpdate.parse(req.body)),
        },
    );
});
