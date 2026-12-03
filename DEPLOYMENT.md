# Orchestrix deployment guide

This file describes the deployment paths that match the current repository. It does not claim that an AWS account or Kubernetes cluster has already been provisioned.

## Local Docker Compose

Prerequisites: Docker Compose v2 and Node 24 compatible images.

Create a local `.env` at the repository root. Keep it out of version control:

```dotenv
MONGO_ROOT_USER=admin
MONGO_ROOT_PASS=<strong-local-password>
JWT_SECRET=<long-random-secret>
NEXT_PUBLIC_API_URL=http://localhost:4000/api
NEXT_PUBLIC_GOOGLE_CLIENT_ID=<Google-Web-client-ID>
GOOGLE_CLIENT_ID=<same-Google-Web-client-ID>
GOOGLE_ALLOWED_DOMAIN=<your-organization-domain>
GOOGLE_ALLOWED_EMAILS=<comma-separated-authorized-emails>
NODE_ENV=development
```

Start the application and inspect health:

```bash
docker compose up --build -d
docker compose ps
```

The browser app is at `http://localhost:3000`; the gateway is at `http://localhost:4000`. For local HTTP, set `COOKIE_SECURE=false` and `FRONTEND_URL`/`CORS_ORIGIN` to `http://localhost:3000`. Google OAuth requires the origin and callback URL to be registered in the Google Cloud OAuth client.

To stop the services, run `docker compose down`. Persistent Mongo volumes remain unless explicitly removed.

## Kubernetes

The manifests in `k8s/` deploy the Next.js frontend, API gateway, four domain services, and four MongoDB StatefulSets. The deployment workflow is opt-in and runs for pushes to `main` only when repository variable `KUBERNETES_DEPLOY_ENABLED` is exactly `true`.

### Cluster prerequisites

- A reachable Kubernetes cluster with a default or configured StorageClass that supports `ReadWriteOnce` PVCs.
- `kubectl`, NGINX Ingress Controller, and DNS pointing `APP_HOST` at the ingress address.
- A TLS Secret named `orchestrix-tls` in namespace `routine-app`, created from a valid certificate for `APP_HOST`.
- Confirmed backup and migration plan before using existing production data. The application does not automatically copy the legacy monolith database into the four service databases.

### GitHub configuration

Set these repository variables:

- `KUBERNETES_DEPLOY_ENABLED=true` only after the cluster and secrets below are ready.
- `APP_HOST` to a hostname only, such as `planner.example.edu` (no scheme or path). The frontend image is built with `https://APP_HOST/api` as its API base URL.
- `NEXT_PUBLIC_GOOGLE_CLIENT_ID` to the Google OAuth Web client ID.
- `GOOGLE_ALLOWED_DOMAIN` to the organization domain allowed to sign in. Production sign-in is rejected when this is missing.

Set these repository secrets:

- `DOCKER_USERNAME`, `DOCKER_PASSWORD` for Docker Hub image publication.
- `KUBECONFIG_B64`, the base64-encoded kubeconfig for the target cluster.
- `JWT_SECRET`, a long random signing secret.
- `GOOGLE_ALLOWED_EMAILS`, a comma-separated allowlist of individual accounts permitted to use the shared workspace. Production sign-in is rejected when this is missing.
- `MONGO_ROOT_USER`, `MONGO_ROOT_PASSWORD` for the four in-cluster MongoDB instances.
- `SUBJECTS_MONGO_URI`, `TEACHERS_MONGO_URI`, `SECTIONS_MONGO_URI`, and `ROUTINES_MONGO_URI` for the respective services.

The Mongo URIs must use the in-cluster service names and database names. URL-encode reserved characters in the username/password:

```text
mongodb://<encoded-user>:<encoded-password>@mongo-subjects:27017/routine_subjects?authSource=admin
mongodb://<encoded-user>:<encoded-password>@mongo-teachers:27017/routine_teachers?authSource=admin
mongodb://<encoded-user>:<encoded-password>@mongo-sections:27017/routine_sections?authSource=admin
mongodb://<encoded-user>:<encoded-password>@mongo-routines:27017/routine_routines?authSource=admin
```

The URI credentials must match `MONGO_ROOT_USER` and `MONGO_ROOT_PASSWORD`. Keep these secrets out of manifests and logs. The workflow publishes SHA-tagged images, renders the host and image references into the manifests, applies runtime secrets, and waits for database and application rollouts.

Each allowlisted email has the same shared workspace access; the application does not currently define separate admin/editor/viewer roles or isolate records by user. Only add accounts trusted to manage the department workspace.

Google Cloud OAuth settings for the web client:

- Authorized JavaScript origin: `https://APP_HOST`
- Authorized redirect URI: `https://APP_HOST/api/auth/google/callback`

### Data migration

The migration utility in `backend/src/migrate-databases.js` copies legacy collections to the service databases. It is not run by CI or Kubernetes automatically because repeating it can overwrite destination records. Take a backup, verify source and destination URIs, run the migration once during a planned cutover, and verify record counts before directing traffic to the new deployment.

### Manual manifest inspection

The GitHub workflow performs environment substitution for `APP_HOST`, `DOCKER_USERNAME`, and `IMAGE_TAG`. For a manual deployment, set those variables, apply `k8s/namespace.yaml` first, create the documented secrets, then render and apply each remaining manifest. Do not apply the raw templates with unresolved `${...}` values.

## CI checks

Pull requests and pushes run backend tests, frontend lint/build, and container builds. Pushes publish Docker images. The Kubernetes deployment step is disabled until `KUBERNETES_DEPLOY_ENABLED=true` and all required repository configuration is present.
