# Orchestrix

Orchestrix is an academic scheduling application for organizing departments, teachers, subjects, sections, and generated weekly timetables. The repository contains a Next.js frontend, an Express API gateway with domain services, MongoDB persistence, Docker Compose for local work, Kubernetes manifests, and Terraform source for AWS infrastructure.

## Current project status

- The frontend production build and backend scheduler unit tests run locally.
- GitHub Actions validates the app and publishes Docker Hub images on pushes.
- Kubernetes deployment is opt-in through the CI workflow and still requires a reachable cluster, configured repository variables/secrets, an ingress controller, DNS, and a TLS Secret.
- Terraform files describe AWS resources; their presence does not mean that AWS infrastructure is currently provisioned.
- Existing monolith data is not migrated automatically during deployment. Review [DEPLOYMENT.md](DEPLOYMENT.md) before moving data or enabling a deployment.

## Features

- Manage teachers, their subject links, subjects, and student sections by department, year, semester, and batch.
- Generate timetables using weekly subject loads, section holidays, teacher availability, and workload constraints.
- View schedules by cohort, section, or teacher; move or swap timetable slots with conflict checks.
- Export timetable views to PDF.
- Sign in with Google OAuth; production Kubernetes requires an organization-domain restriction and an individual account allowlist.
- All allowlisted users share the workspace's current access level; there are no per-user roles or department data partitions yet.

## Architecture

```mermaid
flowchart LR
  Browser --> Frontend[Next.js frontend]
  Frontend --> Gateway[Express API gateway]
  Gateway --> Subjects[Subjects service]
  Gateway --> Teachers[Teachers service]
  Gateway --> Sections[Sections service]
  Gateway --> Routines[Routine service]
  Subjects --> MongoSubjects[(MongoDB)]
  Teachers --> MongoTeachers[(MongoDB)]
  Sections --> MongoSections[(MongoDB)]
  Routines --> MongoRoutines[(MongoDB)]
```

The legacy monolithic backend remains available in Docker Compose for compatibility. The Kubernetes manifests target the gateway plus the four domain services.

## Technology

| Area | Current implementation |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4, TanStack Query, Zustand |
| Backend | Node.js 24, Express 5, Mongoose 9 |
| Database | MongoDB 7 |
| Containers | Docker and Docker Compose |
| Deployment source | Kubernetes manifests and Terraform for AWS |
| CI | GitHub Actions: backend tests, frontend lint/build, container build and image publication |

Exact package versions are recorded in `frontend/package-lock.json` and `backend/package-lock.json`.

## Routes

| Route | Purpose |
|---|---|
| `/dashboard` | Workspace overview |
| `/teachers` | Teacher catalog and subject links |
| `/subjects` | Subject catalog and filters |
| `/sections` | Section records by cohort |
| `/schedule/generate` | Cohort schedule generation |
| `/schedule/view` | Section and teacher timetable views |
| `/schedule/edit` | Move and swap scheduled classes |
| `/admin/diagnostics` | Service health details |
| `/login` | Google sign-in |

## Run locally

Use Node.js 24 and Docker Compose v2. Create a root `.env` file with at least:

```dotenv
MONGO_ROOT_USER=admin
MONGO_ROOT_PASS=<local-password>
JWT_SECRET=<long-random-secret>
NEXT_PUBLIC_API_URL=http://localhost:4000/api
NEXT_PUBLIC_GOOGLE_CLIENT_ID=<Google-Web-client-ID>
GOOGLE_CLIENT_ID=<same-Google-Web-client-ID>
GOOGLE_ALLOWED_DOMAIN=<organization-domain>
GOOGLE_ALLOWED_EMAILS=<comma-separated-authorized-emails>
NODE_ENV=development
COOKIE_SECURE=false
FRONTEND_URL=http://localhost:3000
CORS_ORIGIN=http://localhost:3000
```

Then run:

```bash
docker compose up --build
```

Open `http://localhost:3000`. Do not commit `.env`. See [DEPLOYMENT.md](DEPLOYMENT.md) for Kubernetes prerequisites and CI configuration.

## Validate locally

```bash
cd backend && npm ci && npm test
cd ../frontend && npm ci && npm run lint && npm run build
cd .. && docker compose config --quiet
```

Kubernetes publishing/deployment requires explicit repository configuration; CI does not deploy to an unconfigured cluster.
