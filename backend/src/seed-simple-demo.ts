import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { connectDatabase } from './config/database.js';
import { seedSimpleDemo } from './demo-data/simple-demo.seed.js';
import { models } from './models/model-registry.js';

const credentialFile = fileURLToPath(new URL('../../.env.simple-demo', import.meta.url));
try
{
    try
    {
        await writeFile(
            credentialFile,
            `# Local simple demo. Do not commit.\nDEMO_EMAIL=teacher.simple@familo.test\nDEMO_PASSWORD=FamiloTry-${
                randomBytes(6).toString('hex')
            }\n`,
            { flag: 'wx', mode: 0o600 },
        );
    }
    catch (error)
    {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST')
        {
            throw error;
        }
    }
    const credentials = dotenv.parse(await readFile(credentialFile));
    if (!credentials.DEMO_EMAIL || !credentials.DEMO_PASSWORD)
    {
        throw new Error('Set DEMO_EMAIL and DEMO_PASSWORD in .env.simple-demo');
    }
    await connectDatabase();
    for (const model of Object.values(models))
    {
        await model.init();
    }
    const result = await seedSimpleDemo(credentials.DEMO_EMAIL, credentials.DEMO_PASSWORD);
    console.log(JSON.stringify(result, null, 4));
    console.log(`Email: ${credentials.DEMO_EMAIL}`);
    console.log(`Password: ${credentials.DEMO_PASSWORD}`);
}
finally
{
    await mongoose.disconnect();
}
