import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLocalMongo } from './local-mongo.mjs';

const requireBackend = createRequire(new URL('../backend/package.json', import.meta.url));
const { MongoClient } = requireBackend('mongoose').mongo;
const root = fileURLToPath(new URL('../', import.meta.url));
const probe = net.createServer();
await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const cache = path.join(root, '.cache');
await mkdir(cache, { recursive: true });
const directory = await mkdtemp(path.join(cache, 'mongo-persistence-'));
let mongo;
let client;
try
{
    console.log('Checking initial MongoDB startup...');
    mongo = await startLocalMongo({ port, directory });
    console.log('Checking a real MongoDB transaction...');
    client = new MongoClient(mongo.uri);
    await client.connect();
    const db = client.db('startup-check');
    const session = client.startSession();
    try
    {
        await session.withTransaction(async () =>
        {
            await db.collection('markers').insertOne({ _id: 'survives-restart', value: 8 }, { session });
        });
    }
    finally
    {
        await session.endSession();
    }
    await assert.rejects(() => startLocalMongo({ port, directory }), /already in use/);
    await client.close();
    client = undefined;
    await mongo.stop();
    mongo = undefined;
    console.log('Checking database restart and retained data...');
    mongo = await startLocalMongo({ port, directory });
    client = new MongoClient(mongo.uri);
    await client.connect();
    assert.equal(
        (await client.db('startup-check').collection('markers').findOne({ _id: 'survives-restart' }))
            .value,
        8,
    );
    console.log(
        'PASS: local replica set supports transactions, preserves records across restart, and rejects occupied ports.',
    );
}
finally
{
    await client?.close();
    await mongo?.stop();
}
