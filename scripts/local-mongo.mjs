import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const requireBackend = createRequire(new URL('../backend/package.json', import.meta.url));
const { MongoMemoryServer } = requireBackend('mongodb-memory-server');
const { MongoClient } = requireBackend('mongoose').mongo;

async function checkPort(port)
{
    const probe = net.createServer();
    await new Promise((resolve, reject) =>
    {
        probe.once('error', () =>
            reject(
                new Error(
                    `Port ${port} is already in use. Stop the other local MongoDB process or use its connection URI.`,
                ),
            ));
        probe.listen(port, '127.0.0.1', resolve);
    });
    await new Promise((resolve, reject) => probe.close((error) => (error ? reject(error) : resolve())));
}

// Runs a real disk-backed mongod. Explicit paths and no-cleanup shutdown retain data.
// This loopback-only helper is for development; use secured MongoDB for deployment.
export async function startLocalMongo({
    port = 27018,
    directory = path.join(root, '.data/mongodb'),
} = {})
{
    if (!Number.isInteger(port) || port < 1 || port > 65535)
    {
        throw new Error('Invalid MongoDB port.');
    }
    await checkPort(port);
    await mkdir(directory, { recursive: true });
    const server = await MongoMemoryServer.create(
        {
            binary: { version: '7.0.14', downloadDir: path.join(root, '.cache/mongodb') },
            instance:
            {
                port,
                portGeneration: false,
                dbPath: path.resolve(directory),
                replSet: 'rs0',
                ip: '127.0.0.1',
                storageEngine: 'wiredTiger',
            },
        },
    );
    const actualPort = new URL(server.getUri('tutor')).port;
    if (actualPort !== String(port))
    {
        await server.stop({ doCleanup: false, force: false });
        throw new Error(`MongoDB could not bind port ${port}; another process may have started there.`);
    }
    const client = new MongoClient(server.getUri('admin'),
    {
        directConnection: true,
        serverSelectionTimeoutMS: 10000,
    });
    try
    {
        await client.connect();
        const admin = client.db('admin');
        try
        {
            const { config } = await admin.command({ replSetGetConfig: 1 });
            if (
                config._id !== 'rs0'
                || config.members.length !== 1
                || config.members[0].host !== `127.0.0.1:${port}`
            )
            {
                throw new Error(
                    'The saved local database uses a different replica-set configuration. Use its original port and configuration.',
                );
            }
        }
        catch (error)
        {
            if (error.code !== 94)
            {
                throw error;
            }
            await admin.command(
                { replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: `127.0.0.1:${port}` }] } },
            );
        }
        // Existing data already contains the replica configuration. Do not reconfigure
        // it on restart: wait for the normal single-node election instead.
        const deadline = Date.now() + 60000;
        while (!(await admin.command({ hello: 1 })).isWritablePrimary)
        {
            if (Date.now() >= deadline)
            {
                throw new Error('Timed out waiting for the local MongoDB primary.');
            }
            await setTimeout(200);
        }
    }
    catch (error)
    {
        await server.stop({ doCleanup: false, force: false });
        throw error;
    }
    finally
    {
        await client.close();
    }
    return (
        {
            uri: `mongodb://127.0.0.1:${port}/tutor?replicaSet=rs0&directConnection=true`,
            directory: path.resolve(directory),
            stop: () => server.stop({ doCleanup: false, force: false }),
        }
    );
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url)
{
    try
    {
        const mongo = await startLocalMongo();
        console.log(`MongoDB is ready: ${mongo.uri}`);
        console.log(`Data is saved in: ${mongo.directory}`);
        console.log(
            'Keep this terminal open. In another terminal run: npm run seed, then npm run dev.',
        );
        let stopping = false;
        const stop = async () =>
        {
            if (stopping)
            {
                return;
            }
            stopping = true;
            await mongo.stop();
            console.log('MongoDB stopped. Your data was preserved.');
            process.exit(0);
        };
        process.on('SIGINT', stop);
        process.on('SIGTERM', stop);
    }
    catch (error)
    {
        console.error(error instanceof Error ? error.message : 'Could not start local MongoDB.');
        process.exitCode = 1;
    }
}
