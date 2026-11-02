const path = require('node:path');

module.exports =
{
    apps: [
        {
            name: 'familo-api',
            cwd: path.resolve(__dirname, '../..'),
            script: 'backend/dist/server.js',
            instances: 1,
            exec_mode: 'fork',
            node_args: '--max-old-space-size=128',
            max_memory_restart: '200M',
            exp_backoff_restart_delay: 1000,
            max_restarts: 10,
            min_uptime: '10s',
            kill_timeout: 12000,
            time: true,
            watch: false,
            env: { NODE_ENV: 'production', PORT: '4001', HOST: '127.0.0.1' },
        },
    ],
};
