const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ts = require('typescript');

// dprint handles indentation and blocks; this pass extends Allman to multiline objects.
function formatObjects(source, filename)
{
    const tree = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true);
    const edits = [];
    function visit(node)
    {
        if (ts.isObjectLiteralExpression(node))
        {
            const start = node.getStart(tree);
            const end = node.getEnd();
            const lineStart = source.lastIndexOf('\n', start - 1) + 1;
            const prefix = source.slice(lineStart, start);
            if (source.slice(start, end).includes('\n') && prefix.trim())
            {
                const indent = prefix.match(/^\s*/)[0];
                const whitespace = prefix.match(/[ \t]*$/)[0].length;
                const returned = ts.isReturnStatement(node.parent);
                edits.push(
                    { start: start - whitespace, end: start, text: `${returned ? ' (' : ''}\n${indent}` },
                );
                if (returned)
                {
                    edits.push({ start: end, end, text: ')' });
                }
            }
        }
        ts.forEachChild(node, visit);
    }
    visit(tree);
    for (const edit of edits.sort((a, b) => b.start - a.start))
    {
        source = source.slice(0, edit.start) + edit.text + source.slice(edit.end);
    }
    return source;
}

function filesIn(directory)
{
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry =>
    {
        if (['node_modules', 'dist', '.cache', '.data', '.git', 'test-results'].includes(entry.name))
        {
            return [];
        }
        const file = path.join(directory, entry.name);
        return entry.isDirectory() ? filesIn(file) : [file];
    });
}
const root = path.resolve(__dirname, '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'dprint.json'), 'utf8'));
const files = filesIn(root).filter(file =>
{
    const relative = path.relative(root, file).replaceAll('\\', '/');
    return !relative.endsWith('-lock.json') && (
        /^(backend\/.*\.ts|frontend\/src\/.*\.(ts|tsx)|frontend\/[^/]+\.(ts|json)|backend\/[^/]+\.json|deploy\/.*\.cjs|scripts\/[^/]+\.(mjs|cjs)|tests\/.*\.ts|[^/]+\.(ts|json))$/
            .test(relative)
    );
});
const check = process.argv.includes('--check');
// Check a temporary mirror so checking never modifies workspace files.
const target = check ? fs.mkdtempSync(path.join(os.tmpdir(), 'familo-format-')) : root;
try
{
    if (check)
    {
        for (const file of files)
        {
            const destination = path.join(target, path.relative(root, file));
            fs.mkdirSync(path.dirname(destination), { recursive: true });
            fs.copyFileSync(file, destination);
        }
        config.plugins = config.plugins.map(plugin => path.resolve(root, plugin));
        config.includes = ['**/*.{ts,tsx,json,mjs,cjs}'];
        fs.writeFileSync(path.join(target, 'dprint.json'), JSON.stringify(config, null, 4));
    }
    for (let pass = 0; pass < 2; pass++)
    {
        const result = spawnSync(process.execPath, [path.join(root, 'node_modules/dprint/bin.cjs'), 'fmt'],
        {
            cwd: target,
            stdio: 'inherit',
        });
        if (result.error)
        {
            throw result.error;
        }
        if (result.status !== 0)
        {
            process.exitCode = result.status ?? 1;
        }
        else
        {
            for (const file of files)
            {
                // The temporary config has absolute plugins; compare the real config separately through dprint.
                if (check && path.relative(root, file) === 'dprint.json')
                {
                    continue;
                }
                const destination = path.join(target, path.relative(root, file));
                const original = fs.readFileSync(file, 'utf8');
                const formatted = /\.(ts|tsx|mjs|cjs)$/.test(file)
                    ? formatObjects(fs.readFileSync(destination, 'utf8'), file)
                    : fs.readFileSync(destination, 'utf8');
                if (check && pass === 1 && original !== formatted)
                {
                    console.error(`Needs formatting: ${path.relative(root, file)}`);
                    process.exitCode = 1;
                }
                fs.writeFileSync(destination, formatted);
            }
        }
    }
}
finally
{
    if (check)
    {
        fs.rmSync(target, { recursive: true, force: true });
    }
}
