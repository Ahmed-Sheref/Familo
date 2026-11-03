import { Router } from 'express';
import { getResource, listResource, saveResource } from '../controllers/resource-controller.js';
import { createGroup } from '../services/groups.service.js';
import * as v from '../validators/request-schemas.js';

export const resourceRouter = Router();
resourceRouter.post('/groups', async (req, res) =>
{
    res.status(201).json(
        { success: true, data: await createGroup(req.user.id, v.createGroupSchema.parse(req.body)) },
    );
});
resourceRouter.put('/groups/:id', saveResource('groups', v.groupSchema, true));

for (
    const resource of [
        'students',
        'groups',
        'enrollments',
        'subscription-plans',
        'subscriptions',
        'sessions',
        'attendance',
        'makeup-lessons',
        'credit-transactions',
        'invoices',
        'payments',
    ]
)
{
    resourceRouter.get(`/${resource}`, listResource(resource));
    resourceRouter.get(`/${resource}/:id`, getResource(resource));
}

for (
    const [resource, schema] of [
        ['students', v.studentSchema],
        ['subscription-plans', v.planSchema],
    ] as const
)
{
    resourceRouter.post(`/${resource}`, saveResource(resource, schema));
    resourceRouter.put(`/${resource}/:id`, saveResource(resource, schema, true));
}
