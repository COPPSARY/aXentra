# aXentra

An IT asset inventory system for organizations with several locations. It tracks assets,
software licenses, files and loans, with location-based access for administrators.

| Folder | Contents |
|---|---|
| [`backend/`](backend/README.md) | REST API: Node.js, Express, TypeScript, Supabase |
| [`frontend/`](frontend/README.md) | Web client: Angular, Tailwind CSS |

## Run it locally

Start the API (http://localhost:5000), after following the setup in the backend README:

```bash
cd backend
npm ci
npm run dev
```

Start the web client (http://localhost:4200) in a second terminal:

```bash
cd frontend
npm ci
npm start
```

## Checks

Every pull request runs the type check, tests and build for both projects
(`.github/workflows/ci.yml`).

Browser tests live in `frontend/e2e/` and start the backend and frontend themselves.
They need a local Postgres and PostgREST, set up as in the workflow file, and Google Chrome:

```bash
cd frontend
npm run e2e
```

They always use a throwaway local database, never the project from your local configuration.
