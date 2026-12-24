# aXentra web client

The browser app for [aXentra](../README.md), an IT asset inventory system. It is an Angular 21 single-page app that works with the [aXentra API](../backend/README.md).

## Technology

| Area | Technology |
|---|---|
| Framework | Angular 21 with standalone components |
| Language | TypeScript (strict) |
| State and HTTP | Angular signals and RxJS |
| Styling | Tailwind CSS 4 and CSS design tokens |
| Icons | Lucide |
| Labels and scanning | ZXing and JsBarcode |
| Tests | Karma, Jasmine and fast-check |

## Quick start

You need Node.js 20.19 or later (or 22.12 or later), npm and a [running backend](../backend/README.md#quick-start).

```bash
npm ci
npm start
```

Open `http://localhost:4200`. The page reloads when you save a source file.

The development build calls the API at `http://localhost:5000/api`. If the page loads but every request is blocked by CORS, add `http://localhost:4200` to the origins the backend allows.

## Commands

Run these from the `frontend/` directory.

| Task | Command |
|---|---|
| Start the development server | `npm start` |
| Build for production | `npm run build` |
| Rebuild on change | `npm run watch` |
| Run tests in Chrome and watch for changes | `npm test` |
| Run tests once without a window | `npm test -- --watch=false --browsers=ChromeHeadless` |
| Run one test file | `npm test -- --watch=false --browsers=ChromeHeadless --include='**/auth.interceptor.spec.ts'` |

The production build is written to `dist/`. It also type-checks the code and templates.

## Browser tests

The browser tests in `e2e/` check the whole system: they start the real backend and web client, then sign in, open the main pages, and loan and return an asset.

```bash
npm run e2e
```

They need Google Chrome and a local Postgres and PostgREST, set up as in the [CI workflow](../.github/workflows/ci.yml). Ports 4200 and 5000 must be free. The tests always use a throwaway local database, never the project from your local configuration.

## Main pages

| Path | Page | Access |
|---|---|---|
| `/dashboard` | Inventory summary | Signed in |
| `/assets` | Asset types and assets | Signed in |
| `/assets/loans` | Asset loans | Signed in |
| `/licenses` | Software licenses | Signed in |
| `/files` | Files | Signed in |
| `/location` | Location selection | Signed in |
| `/users/profiles` | Profiles | Administrators and super administrators |
| `/users` | User administration | Super administrators |
| `/public/loan/:token` | Shared loan | Anyone with the link |

Most pages also need a selected location. All routes are defined in [`app.routes.ts`](src/app/app.routes.ts) and load on demand.

## Project structure

```text
src/
├── app/
│   ├── core/            App-wide services
│   │   ├── auth/        Session, route guards and HTTP interceptor
│   │   ├── location/    Selected location
│   │   ├── realtime/    Live updates
│   │   └── search/      Global search
│   ├── features/        Pages, components and services for each area
│   │   ├── assets/      Assets, asset types, labels and loans
│   │   ├── auth/        Sign-in and password reset
│   │   ├── dashboard/
│   │   ├── files/
│   │   ├── licenses/
│   │   ├── location/
│   │   ├── profile/     The signed-in user's own profile
│   │   ├── public-loan/ Shared loan page
│   │   └── users/       Users and profiles
│   ├── shared/          Reusable components, layout, patterns and tokens
│   └── app.routes.ts    All routes
├── environments/        API address for each build
└── styles.css           Global styles and design tokens
```

## How it works

- **Authentication:** the [HTTP interceptor](src/app/core/auth/auth.interceptor.ts) adds the access token to API requests. If a request is rejected because the session expired, it refreshes the session once and retries. Services should not add tokens themselves.
- **Access:** route guards control navigation only. The backend decides what a user can read or change.
- **Location:** the selected location is remembered in the browser and used by the feature services.
- **Live updates:** the app listens to an event stream from the API.

## Conventions

- Use standalone components and add new pages as lazy-loaded routes.
- Use `inject()` for dependencies, signals for state and observables for HTTP.
- Use `@if` and `@for` in templates.
- Check `src/app/shared/` before building a new button, select, table or dialog.
- Use the design tokens in `src/styles.css` instead of fixed colors and radii. When a token changes, update `src/app/shared/tokens/token-table.ts` too.
- Keep test files next to the code they cover, named `*.spec.ts`.
