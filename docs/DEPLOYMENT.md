# Deployment

FAMILO has a static frontend and a Node.js API. Browser requests must reach the frontend and `/api` through the same origin. Business data lives in MongoDB; publishing the repository does not publish or migrate local accounts and records.

## Environment

Use `.env.example` as the configuration reference. Supply production values through your host's secret management or an untracked `.env` file with restricted permissions.

| Variable                                      | Purpose                                                                                         |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                    | Set to `production` for production cookie behavior.                                             |
| `HOST` / `PORT`                               | API listen address and port. Prefer loopback behind a local reverse proxy.                      |
| `MONGODB_URI`                                 | Authenticated connection to a private replica set or Atlas database.                            |
| `JWT_SECRET`                                  | A unique, randomly generated secret of at least 32 characters.                                  |
| `FRONTEND_ORIGIN`                             | Exact HTTPS origin used by the browser, without a path.                                         |
| `TRUST_PROXY`                                 | Use `1` only behind exactly one trusted proxy that overwrites forwarded headers; otherwise `0`. |
| `FAMILO_BACKUP_DIR`                           | Optional persistent backup directory, outside release folders.                                  |
| `DOCKER_FRONTEND_ORIGIN`                      | Browser origin supplied to the API by Docker Compose.                                           |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Optional initial administrator provisioning through the seed command.                           |

Generate a production JWT secret independently of development. Never commit environment files, database credentials, student exports, or backup contents.

## Local Docker Compose

```bash
docker compose up -d --build
docker compose ps
```

Open [localhost:8080](http://localhost:8080). Nginx serves the frontend and proxies `/api` to the API container. The `mongo_data` volume retains the database across container restarts and `docker compose down`.

The supplied MongoDB service has no database authentication and publishes its port on loopback. This configuration is for local development. Use an authenticated private replica set or Atlas for production.

For optional administrator provisioning after setting its environment values:

```bash
docker compose exec api node backend/dist/seed.js
```

## VM deployment

The repository includes a PM2 process configuration and an Nginx location template under `deploy/azure/`. They can be adapted to a Linux VM.

Build and package the backend from your development checkout:

```bash
npm run package:azure
```

The output is `.cache/familo-backend.tar.gz`. The package includes compiled backend code, workspace manifests, the lockfile, and deployment configuration. It excludes environment files, dependencies, and database contents.

Extract it into your chosen release directory, configure production environment values, and install runtime dependencies on the target host:

```bash
npm ci --omit=dev --workspace backend --include-workspace-root=false
pm2 start deploy/azure/ecosystem.config.cjs
curl --fail http://127.0.0.1:4001/api/health
```

The PM2 configuration listens on `127.0.0.1:4001` and uses one process. Its memory restart threshold is a restart policy, not a hard memory limit. Configure PM2 startup persistence for your host and monitor memory, restarts, logs, and disk space.

Include `deploy/azure/familo-nginx-location.conf` inside your HTTPS server block. It maps `/familo/api/` to the local `/api/` route. Validate with `nginx -t` before reloading. For another proxy topology, adjust forwarded headers and `TRUST_PROXY` to match the actual trusted chain.

## Frontend hosting

Build the frontend and serve `frontend/dist` with SPA fallback to `index.html`:

```bash
npm run build
```

Use the supplied frontend Nginx configuration when serving the API at the same host. For Vercel, use `frontend` as the project's Root Directory. `frontend/vercel.json` defines an `/api` proxy followed by the SPA fallback and disables API response caching.

The checked-in proxy destination belongs to this project's deployment. A fork must replace that destination with its own API URL before deploying. Set the API's `FRONTEND_ORIGIN` to the exact frontend origin; preview domains are not automatically allowed.

Production sessions use `Secure`, `HttpOnly`, and `SameSite=Strict` cookies. Keep browser traffic same-origin through the proxy. Vite's development and preview servers are not production application servers.

## Backups and operations

Use `FAMILO_BACKUP_DIR` for a persistent writable directory outside replaceable releases or containers. The application stores teacher-scoped snapshots; they contain student information and should be protected accordingly. Login passwords and session secrets are excluded from workspace exports.

Restoration previews and validates a snapshot, requires explicit confirmation, creates a recovery snapshot, and replaces that teacher's business records transactionally. Account credentials and audit history are retained. Keep an additional copy off-host and test recovery regularly. Workspace snapshots complement database backups; they do not replace a full operational recovery plan.

After deployment, verify health, registration/login, session persistence, attendance, payment collection, reports, and backup export/restore using disposable test records. Check that foreign origins are rejected and database ports remain private.
