# aXentra

**IT asset inventory for organizations with several locations.**

aXentra keeps one record of the equipment, software licenses and files an IT team is responsible for: what exists, where it is, who has it, and when it is due back. Administrators work within the locations assigned to them, while super administrators manage the whole organization.

![Angular 21](https://img.shields.io/badge/Angular-21-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Express 4](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?logo=supabase&logoColor=white)

[Features](#features) · [Architecture](#architecture) · [Getting started](#getting-started) · [Development](#development) · [Documentation](#documentation)

## Features

- **Asset inventory:** define your own asset types and fields, then record products, specifications, photos and status for each asset.
- **Labels and scanning:** print QR code labels and scan them with a device camera to open an asset.
- **Loans:** lend one or more assets to a person, extend or return them, and track overdue loans. A loan can be shared through a public link that shows limited details.
- **Software licenses:** track expiry dates and available seats, and assign licenses to assets.
- **Files:** store documents and images, and link them to other records.
- **Search and dashboard:** search across resources and see inventory totals, upcoming returns and expiring items.
- **Activity history:** see who changed what, and when.
- **Live updates:** changes made by other users appear without a page reload.

### Roles

| Role | Access |
|---|---|
| `admin` | Manages assets, loans, licenses, files and profiles in assigned locations |
| `super_admin` | Has the same abilities in every location, and also manages users and locations |

The API enforces these rules on every protected request.

## Architecture

```mermaid
flowchart LR
    Browser[Angular web client] -->|REST| API[Express API]
    API -->|Live events| Browser
    API --> DB[(PostgreSQL)]
    API --> Storage[(File storage)]
    Realtime[Realtime] --> API
    DB --> Realtime
    subgraph Supabase
        DB
        Storage
        Realtime
    end
```

The browser talks only to the API, which handles authentication, access rules and all access to Supabase.

| Part | Built with |
|---|---|
| [`frontend/`](frontend/README.md) | Angular 21, TypeScript, Tailwind CSS 4, RxJS |
| [`backend/`](backend/README.md) | Node.js, Express 4, TypeScript, Joi |
| Data and files | Supabase: PostgreSQL, Storage, Realtime |
| Tests | Vitest and Supertest (backend), Karma and Jasmine (frontend) |

## Getting started

### Requirements

- Node.js 20.19 or later, or 22.12 or later, and npm
- A Supabase project

### 1. Clone the repository

```bash
git clone https://github.com/COPPSARY/aXentra.git
cd aXentra
```

### 2. Prepare the database

For a new database, run [`schema.sql`](backend/migrations/schema.sql) in the Supabase SQL editor, then run each `migration_*.sql` file from [`backend/migrations/`](backend/migrations/) in filename order.

### 3. Start the API

Complete the [backend configuration](backend/README.md#2-configure-the-service) first, then run:

```bash
cd backend
npm ci
npm run dev
```

The API runs at `http://localhost:5000`. Open `http://localhost:5000/health` to check that it is up.

### 4. Start the web client

In a second terminal, from the repository root:

```bash
cd frontend
npm ci
npm start
```

Open `http://localhost:4200`.

There is no public sign-up. On a new database, the first super administrator must be [added directly to the database](backend/README.md#5-create-the-first-account).

## Development

The backend and frontend are separate npm projects, so run commands inside the folder you are working on.

| Task | `backend/` | `frontend/` |
|---|---|---|
| Start with live reload | `npm run dev` | `npm start` |
| Run tests | `npm test` | `npm test` |
| Check types | `npm run typecheck` | `npm run build` |
| Build for production | `npm run build` | `npm run build` |

```text
aXentra/
├── backend/
│   ├── migrations/      Database schema and changes
│   └── src/
│       ├── config/      Startup and permissions
│       ├── docs/        OpenAPI specification and module guides
│       ├── features/    One folder per feature
│       └── shared/      Code used across features
└── frontend/
    ├── public/          Static files
    └── src/app/
        ├── core/        Authentication, location, search and live updates
        ├── features/    One folder per area of the app
        └── shared/      Reusable components, layout and design tokens
```

### Contributing

1. Create a branch from `main`.
2. Make the change and add or update its tests.
3. Run the tests and build for each project you changed.
4. Open a pull request that explains what changed and why.

The [CI workflow](.github/workflows/ci.yml) type-checks, tests and builds both projects for each pull request.

When an endpoint changes, update its OpenAPI entry and the matching frontend types in the same pull request.

## Documentation

| Document | Covers |
|---|---|
| [Backend README](backend/README.md) | Setup, commands, access control and API areas |
| [Backend onboarding](backend/ONBOARDING.md) | Making a first backend change |
| [Module guides](backend/src/docs/markdown/) | Rules and endpoints for each backend module |
| [Frontend README](frontend/README.md) | Setup, structure and conventions |
| API reference | Swagger UI at `http://localhost:5000/api/docs` while the development API is running |
