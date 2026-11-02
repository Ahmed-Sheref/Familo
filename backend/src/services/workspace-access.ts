import { type ClientSession, type Model } from 'mongoose';
import { DEFAULT_TIMEZONE } from '../config/timezone.js';
import { AuditLog } from '../models/audit-log.model.js';
import { AppSettings } from '../models/teacher-settings.model.js';
import { assert } from '../utils/errors.js';
export async function owned(
    model: Model<any>,
    owner: string,
    id: string,
    session?: ClientSession,
): Promise<any>
{
    const doc = await model.findOne({ _id: id, owner }).session(session ?? null);
    assert(doc, 'السجل غير موجود', 404);
    return doc;
}
export async function audit(
    owner: string,
    action: string,
    entity: string,
    entityId: unknown,
    session: ClientSession,
    details?: unknown,
)
{
    await AuditLog.create([{ owner, actor: owner, action, entity, entityId, details }], { session });
}
export async function settings(owner: string, session?: ClientSession): Promise<any>
{
    return (
        (await AppSettings.findOne({ owner }).session(session ?? null))
            ??
            {
                businessName: 'FAMILO',
                currency: 'SAR',
                timezone: DEFAULT_TIMEZONE,
                lowCreditThreshold: 3,
                expiryWarningDays: 7,
                carryover: false,
                trialChargeable: false,
            }
    );
}
