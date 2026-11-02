import { Router } from 'express';
import { correctionInput, correctNotebookAttendance } from '../services/attendance-corrections.service.js';
import { attendanceSummary, summaryQuery } from '../services/attendance-summary.js';
import {
    addNotebookStudent,
    configureNotebook,
    createNotebook,
    newNotebook,
    notebookData,
    notebookLesson,
    notebookRules,
    notebookStudent,
    recordNotebookLesson,
    undoNotebookLesson,
} from '../services/lesson-register.service.js';
import * as v from '../validators/request-schemas.js';

export const lessonRegisterRouter = Router();

lessonRegisterRouter.get('/students/:id/attendance-summary', async (req, res) =>
{
    res.json(
        {
            success: true,
            data: await attendanceSummary(
                req.user.id,
                v.id.parse(req.params.id),
                summaryQuery.parse(req.query),
            ),
        },
    );
});

lessonRegisterRouter.post('/attendance/:id/correct', async (req, res) =>
{
    res.json(
        {
            success: true,
            data: await correctNotebookAttendance(
                req.user.id,
                v.id.parse(req.params.id),
                correctionInput.parse(req.body),
            ),
        },
    );
});

lessonRegisterRouter.get('/notebooks', async (req, res) =>
{
    res.json({ success: true, data: await notebookData(req.user.id) });
});

lessonRegisterRouter.post('/notebooks', async (req, res) =>
{
    res.status(201).json(
        { success: true, data: await createNotebook(req.user.id, newNotebook.parse(req.body)) },
    );
});

lessonRegisterRouter.get('/notebooks/:kind/:id', async (req, res) =>
{
    res.json(
        {
            success: true,
            data: await notebookData(req.user.id, req.params.kind as string, v.id.parse(req.params.id)),
        },
    );
});

lessonRegisterRouter.put('/notebooks/:kind/:id/rules', async (req, res) =>
{
    res.json(
        {
            success: true,
            data: await configureNotebook(
                req.user.id,
                req.params.kind as string,
                v.id.parse(req.params.id),
                notebookRules.parse(req.body),
            ),
        },
    );
});

lessonRegisterRouter.post('/notebooks/:kind/:id/students', async (req, res) =>
{
    res.status(201).json(
        {
            success: true,
            data: await addNotebookStudent(
                req.user.id,
                req.params.kind as string,
                v.id.parse(req.params.id),
                notebookStudent.parse(req.body),
            ),
        },
    );
});

lessonRegisterRouter.post('/notebooks/:kind/:id/lessons', async (req, res) =>
{
    res.status(201).json(
        {
            success: true,
            data: await recordNotebookLesson(
                req.user.id,
                req.params.kind as string,
                v.id.parse(req.params.id),
                notebookLesson.parse(req.body),
            ),
        },
    );
});

lessonRegisterRouter.post('/notebooks/:kind/:id/lessons/:lesson/undo', async (req, res) =>
{
    res.json(
        {
            success: true,
            data: await undoNotebookLesson(
                req.user.id,
                req.params.kind as string,
                v.id.parse(req.params.id),
                v.id.parse(req.params.lesson),
            ),
        },
    );
});
