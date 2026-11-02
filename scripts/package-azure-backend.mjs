import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
function run(command, args)
{
    const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
    if (result.error)
    {
        throw result.error;
    }
    if (result.status !== 0)
    {
        throw new Error(`${command} failed (${result.status}).`);
    }
}
// Build on the developer computer; the small VM only installs runtime dependencies.
run(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'backend/tsconfig.json']);
await mkdir(path.join(root, '.cache'), { recursive: true });
const staging = await mkdtemp(path.join(root, '.cache', 'azure-backend-'));
async function copy(relative)
{
    const destination = path.join(staging, relative);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(path.join(root, relative), destination);
}
async function copyCurrentOutput(relative = '')
{
    for (const entry of await readdir(path.join(root, 'backend/src', relative), { withFileTypes: true }))
    {
        const source = path.join(relative, entry.name);
        if (entry.isDirectory())
        {
            await copyCurrentOutput(source);
        }
        else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts'))
        {
            // Whitelist outputs of current source files, excluding stale compiled modules.
            await copy(path.join('backend/dist', source.replace(/\.ts$/, '.js')));
        }
    }
}
await copyCurrentOutput();
for (
    const relative of [
        'package.json',
        'package-lock.json',
        'backend/package.json',
        'frontend/package.json',
        'deploy/azure/ecosystem.config.cjs',
        'deploy/azure/familo-nginx-location.conf',
    ]
)
{
    await copy(relative);
}
const archive = path.join(root, '.cache', 'familo-backend.tar.gz');
run('tar', [
    '-czf',
    archive,
    '-C',
    staging,
    'package.json',
    'package-lock.json',
    'backend',
    'frontend',
    'deploy',
]);
console.log(`Backend package ready: ${archive}`);
console.log('Production credentials and local database files are not included.');
