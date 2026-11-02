import { Router } from 'express';
import { z } from 'zod';
import { Notification } from '../models/notification.model.js';
import { AppSettings } from '../models/teacher-settings.model.js';
import { dashboard } from '../services/dashboard.service.js';
import { refreshNotifications } from '../services/notifications.service.js';
import { audit, owned, settings } from '../services/workspace-access.js';
import {
    createSnapshot,
    listBackups,
    readBackup,
    restoreSnapshot,
    saveBackup,
    validateSnapshot,
} from '../services/workspace-backups.service.js';
import { transaction } from '../utils/transaction.js';
import * as v from '../validators/request-schemas.js';

export const workspaceRouter = Router();

workspaceRouter.get('/backups', async (req, res) =>
{
    res.json({ success: true, data: await listBackups(req.user.id) });
});

workspaceRouter.post('/backups', async (req, res) =>
{
    res.json({ success: true, data: await saveBackup(req.user.id) });
});

workspaceRouter.get('/backups/export', async (req, res) =>
{
    res.json({ success: true, data: await createSnapshot(req.user.id) });
});

workspaceRouter.get('/backups/file/:name', async (req, res) =>
{
    res.json({ success: true, data: await readBackup(req.user.id, String(req.params.name)) });
});

workspaceRouter.post('/backups/preview', async (req, res) =>
{
    res.json({ success: true, data: await validateSnapshot(req.user.id, req.body) });
});

workspaceRouter.post('/backups/restore', async (req, res) =>
{
    const input = z.object({ snapshot: z.unknown(), confirmation: z.literal('RESTORE') }).strict().parse(
        req.body,
    );
    res.json({ success: true, data: await restoreSnapshot(req.user.id, input.snapshot) });
});

workspaceRouter.get('/dashboard', async (req, res) =>
{
    res.json({ success: true, data: await dashboard(req.user.id) });
});

workspaceRouter.get('/notifications', async (req, res) =>
{
    const data = await refreshNotifications(req.user.id);
    res.json({ success: true, data });
});

workspaceRouter.patch('/notifications/:id', async (req, res) =>
{
    const input = z.object({ read: z.boolean() }).strict().parse(req.body);
    const doc = await Notification.findOneAndUpdate(
        { owner: req.user.id, _id: v.id.parse(req.params.id) },
        { $set: input },
        { new: true },
    );
    if (!doc)
    {
        await owned(Notification, req.user.id, String(req.params.id));
    }
    res.json({ success: true, data: doc });
});

workspaceRouter.get('/settings', async (req, res) =>
{
    res.json({ success: true, data: await settings(req.user.id) });
});

workspaceRouter.put('/settings', async (req, res) =>
{
    const input = v.settingsSchema.parse(req.body);
    const data = await transaction(async (session) =>
    {
        const doc = await AppSettings.findOneAndUpdate(
            { owner: req.user.id },
            { $set: input },
            { upsert: true, new: true, runValidators: true, session },
        );
        await audit(req.user.id, 'settings.update', 'AppSettings', doc._id, session);
        return doc;
    });
    res.json({ success: true, data });
});
