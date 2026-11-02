import { Router } from 'express';
import { z } from 'zod';
import {
    editScheduledLesson,
    scheduleDay,
    scheduleEdit,
    scheduleInput,
    scheduleNotebook,
} from '../services/lesson-schedule.service.js';
import { changeScheduledStatus, scheduleAction } from '../services/lesson-schedule.service.js';
import { saveWeeklyPlan, weeklyPlan } from '../services/weekly-timetable.service.js';
import * as v from '../validators/request-schemas.js';

export const scheduleRouter = Router();

scheduleRouter.post('/weekly-planner', async (req, res) =>
{
    res.status(201).json(
        { success: true, data: await saveWeeklyPlan(req.user.id, weeklyPlan.parse(req.body)) },
    );
});

scheduleRouter.post('/notebook-schedule/:id/status', async (req, res) =>
{
    res.json(
        {
            success: true,
            data: await changeScheduledStatus(
                req.user.id,
                v.id.parse(req.params.id),
                scheduleAction.parse(req.body),
            ),
        },
    );
});

scheduleRouter.get('/notebook-schedule', async (req, res) =>
{
    const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(req.query.day);
    const view = z.enum(['day', 'week', 'month']).default('day').parse(req.query.view);
    res.json({ success: true, data: await scheduleDay(req.user.id, day, view) });
});

scheduleRouter.post('/notebook-schedule', async (req, res) =>
{
    res.status(201).json(
        { success: true, data: await scheduleNotebook(req.user.id, scheduleInput.parse(req.body)) },
    );
});

scheduleRouter.patch('/notebook-schedule/:id', async (req, res) =>
{
    res.json(
        {
            success: true,
            data: await editScheduledLesson(
                req.user.id,
                v.id.parse(req.params.id),
                scheduleEdit.parse(req.body),
            ),
        },
    );
});
