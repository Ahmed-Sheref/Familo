import { Router } from 'express';
import { z } from 'zod';
import { csv } from '../services/csv-export.js';
import { reportExportRows } from '../services/report-export.js';
import { reports } from '../services/reports.service.js';
import { settings } from '../services/workspace-access.js';
import * as v from '../validators/request-schemas.js';

export const reportsRouter = Router();

const reportQuery = z
    .object(
        {
            from: z.string().datetime({ offset: true }).optional(),
            to: z.string().datetime({ offset: true }).optional(),
            student: v.id.optional(),
            group: v.id.optional(),
            language: z.enum(['ar', 'en']).default('ar'),
            export: z
                .enum([
                    'payments',
                    'invoices',
                    'attendance',
                    'sessions',
                    'subscriptions',
                    'dailyRevenue',
                    'weeklyRevenue',
                    'monthlyRevenue',
                    'revenueByStudent',
                    'paymentMethods',
                    'performance',
                    'unpaidInvoices',
                ])
                .optional(),
        },
    )
    .strict();

reportsRouter.get('/reports', async (req, res) =>
{
    const query = reportQuery.parse(req.query);
    const data = await reports(req.user.id, query.from, query.to, query.student, query.group);
    if (query.export)
    {
        const config = await settings(req.user.id);
        const flat = reportExportRows(data, query.export, config.timezone, query.language, config.currency);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${query.export}.csv"`);
        res.send(csv(flat));
        return;
    }
    res.json({ success: true, data });
});
