import { Router } from 'express';
import { getResource, listResource, saveResource } from '../controllers/resource-controller.js';
import * as v from '../validators/request-schemas.js';

export const resourceRouter = Router();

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
        ['groups', v.groupSchema],
        ['subscription-plans', v.planSchema],
    ] as const
)
{
    resourceRouter.post(`/${resource}`, saveResource(resource, schema));
    resourceRouter.put(`/${resource}/:id`, saveResource(resource, schema, true));
}
