import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { connectDatabase } from './config/database.js';
import { seedDemoNotebooks } from './demo-data/demo-lesson-register.seed.js';
import { demoSummary, seedDemoWorkspace } from './demo-data/full-demo.seed.js';
import { models } from './models/model-registry.js';

const credentialFile = fileURLToPath(new URL('../../.env.demo', import.meta.url));
try
{
    let credentials: Record<string, string>;
    try
    {
        credentials = dotenv.parse(await readFile(credentialFile));
    }
    catch (error)
    {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
        {
            throw error;
        }
        const contents =
            `# Local demo account only. Do not commit this file.\nDEMO_EMAIL=demo@familo.test\nDEMO_PASSWORD=FamiloDemo-${
                randomBytes(6).toString('hex')
            }\n`;
        try
        {
            await writeFile(credentialFile, contents, { flag: 'wx', mode: 0o600 });
        }
        catch (writeError)
        {
            if ((writeError as NodeJS.ErrnoException).code !== 'EEXIST')
            {
                throw writeError;
            }
        }
        credentials = dotenv.parse(await readFile(credentialFile));
    }
    if (!credentials.DEMO_EMAIL || !credentials.DEMO_PASSWORD)
    {
        throw new Error('Set DEMO_EMAIL and DEMO_PASSWORD in .env.demo.');
    }
    await connectDatabase();
    for (const model of Object.values(models))
    {
        await model.init();
    }
    const result = await seedDemoWorkspace(
        { email: credentials.DEMO_EMAIL, password: credentials.DEMO_PASSWORD },
    );
    await seedDemoNotebooks(result.userId);
    console.log(result.created ? 'Demo workspace created.' : 'Existing demo workspace preserved.');
    console.log(JSON.stringify({ ...result, ...await demoSummary(result.userId) }, null, 4));
    console.log(`Email: ${credentials.DEMO_EMAIL}`);
    console.log(`Password: ${credentials.DEMO_PASSWORD}`);
}
finally
{
    await mongoose.disconnect();
}
