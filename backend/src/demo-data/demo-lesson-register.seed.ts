import { DateTime } from 'luxon';
import { createHash } from 'node:crypto';
import { Group } from '../models/group.model.js';
import { User } from '../models/user.model.js';
import {
    configureNotebook,
    notebookData,
    notebookLesson,
    recordNotebookLesson,
} from '../services/lesson-register.service.js';
import { assert } from '../utils/errors.js';

/** Add notebook examples only to the explicitly marked demo account, once. */
export async function seedDemoNotebooks(owner: string)
{
    const user = await User.findById(owner).select('+demoSeed +demoNotebookSeed');
    assert(user?.demoSeed === 'familo-demo-v1', 'Notebook examples are restricted to the demo account.', 409);
    if (user.demoNotebookSeed === 'v1')
    {
        return;
    }
    const anchor = user.createdAt;
    const now = DateTime.fromJSDate(anchor).setZone('Africa/Cairo');
    const groups = await Group.find({ owner, status: 'active' }).sort({ createdAt: 1, _id: 1 });
    for (const [index, group] of groups.entries())
    {
        if (!group.notebook)
        {
            await configureNotebook(owner, 'group', String(group._id),
            {
                mode: 'lessons',
                quota: 4,
                price: index === 0 ? 40000 : 50000,
                termName: '',
            });
        }
        const book = await notebookData(owner, 'group', String(group._id)) as any;
        let postponed: any;
        for (let day = 0; day < 5; day++)
        {
            const hash = createHash('sha256').update(`notebook-demo-v1:${owner}:${group._id}:${day}`).digest(
                'hex',
            );
            const requestKey = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${
                hash.slice(17, 20)
            }-${hash.slice(20, 32)}`;
            const lesson = await recordNotebookLesson(
                owner,
                'group',
                String(group._id),
                notebookLesson.parse(
                    {
                        startsAt: now.minus({ days: 8 - day }).toUTC().toISO(),
                        status: day === 2 ? 'postponed' : 'completed',
                        ...(day === 3 ? { replaces: String(postponed._id) } : {}),
                        notes: 'مثال دفتر تجريبي: الحضور يتحسب، المؤجلة لا تتحسب، والدفع بعد ٤ حصص.',
                        requestKey,
                        rows: book.members.map((member: any, student: number) => (
                            {
                                enrollment: String(member._id),
                                status: student === 2 && day === 1 ? 'absent' : 'present',
                            }
                        )),
                    },
                ),
            );
            if (day === 2)
            {
                postponed = lesson;
            }
        }
    }
    await User.updateOne({ _id: owner }, { $set: { demoNotebookSeed: 'v1' } });
}
