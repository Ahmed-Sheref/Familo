import { Router } from 'express';
import { Student } from '../models/student.model.js';
import { saveEnrollment } from '../services/enrollments.service.js';
import { audit, owned } from '../services/workspace-access.js';
import { transaction } from '../utils/transaction.js';
import * as v from '../validators/request-schemas.js';

export const studentsRouter = Router();

studentsRouter.post('/students/:id/archive', async (req, res) =>
{
    const data = await transaction(async (session) =>
    {
        const doc = await owned(Student, req.user.id, v.id.parse(req.params.id), session);
        doc.status = 'archived';
        await doc.save({ session });
        await audit(req.user.id, 'student.archive', 'Student', doc._id, session);
        return doc;
    });
    res.json({ success: true, data });
});

studentsRouter.post('/enrollments', async (req, res) =>
{
    res
        .status(201)
        .json({ success: true, data: await saveEnrollment(req.user.id, v.enrollmentSchema.parse(req.body)) });
});

studentsRouter.put('/enrollments/:id', async (req, res) =>
{
    res.json(
        {
            success: true,
            data: await saveEnrollment(
                req.user.id,
                v.enrollmentSchema.parse(req.body),
                v.id.parse(req.params.id),
            ),
        },
    );
});
