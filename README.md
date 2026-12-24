<div align="center">

# aXentra

**A full-stack IT asset management system for organizations with several locations.**

Know what you own, where it is, who has it, and when it is due back.

[![CI](https://github.com/COPPSARY/aXentra/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/COPPSARY/aXentra/actions/workflows/ci.yml)
![Angular 21](https://img.shields.io/badge/Angular-21-DD0031?logo=angular&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express-5FA04E?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?logo=supabase&logoColor=white)

[Features](#features) · [How it works](#how-it-works) · [Quick start](#quick-start) · [Project structure](#project-structure) · [Development](#development) · [Documentation](#documentation)

</div>

![aXentra dashboard with overdue loans, upcoming returns, warranties and inventory status](docs/images/dashboard.png)

aXentra replaces the spreadsheets an IT team uses to track equipment. Assets, loans, software licenses, files and people live in one system, so a laptop's record also shows its label, warranty and current borrower.

It is one TypeScript application from the browser to the API, backed by PostgreSQL. This repository holds all of it: the web app, the API and the database schema.

## Features

| Area | What you can do |
|---|---|
| **Assets** | Create your own asset types with custom fields. Record products, serial numbers, warranties, photos and status. |
| **Labels and scanning** | Print labels with a QR code and barcode, then scan one with a device camera to open the asset. |
| **Loans** | Lend several assets at once, extend the due date, return items one by one or together, and see what is overdue. Share a read-only loan page by link. |
| **Software licenses** | Track expiry dates and seats, and assign licenses to the assets that use them. |
| **Files** | Keep invoices, manuals and photos, and link them to assets and licenses. |
| **Dashboard** | See overdue loans, returns due this week, equipment out of service and warranties about to end. |
| **Search** | Find assets, people, products, licenses and files from one search box. |
| **Activity history** | See who changed what, and when. |

<table>
  <tr>
    <td width="50%"><img src="docs/images/asset.png" alt="Asset page with its details, current loan and printable label"></td>
    <td width="50%"><img src="docs/images/loans.png" alt="Loan list showing ongoing, overdue and returned loans"></td>
  </tr>
  <tr>
    <td align="center">An asset with its label and current loan</td>
    <td align="center">Loans, with overdue ones marked</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/loan.png" alt="Loan page with items, borrower and return progress"></td>
    <td width="50%"><img src="docs/images/licenses.png" alt="Software licenses with expiry dates and seats used"></td>
  </tr>
  <tr>
    <td align="center">One loan, its items and return progress</td>
    <td align="center">Licenses with expiry dates and seats</td>
  </tr>
</table>

<sub>The screenshots use made-up data.</sub>

## How it works

```mermaid
flowchart LR
    User([Administrator]) --> Web
    Guest([Loan link visitor]) --> Web

    subgraph aXentra
        Web["Web app<br/>Angular, Tailwind CSS"]
        API["API<br/>Express, TypeScript"]
        Web -- "requests" --> API
        API -- "live updates" --> Web
    end

    subgraph Supabase
        DB[("PostgreSQL")]
        Files[("File storage")]
        Events["Realtime"]
        DB --> Events
    end

    API --> DB
    API --> Files
    Events --> API
```

The web app never talks to the database directly. Every action goes through the API, which checks it before anything is saved. For example, when an administrator lends a laptop:

```mermaid
sequenceDiagram
    actor Admin as Administrator
    participant Web as Web app
    participant API
    participant DB as PostgreSQL
    participant Others as Other open browsers

    Admin->>Web: Fill in the loan form
    Web->>API: Create the loan
    API->>API: Check session, role, location and input
    API->>DB: Save the loan and mark the assets as loaned
    API-->>Web: Return the new loan
    Web-->>Admin: Show the loan page
    DB-->>API: Report the change
    API-->>Others: Send a live update
```

### Technology

| Layer | Built with | Responsible for |
|---|---|---|
| Web app | Angular 21, TypeScript, Tailwind CSS 4, RxJS | Pages, forms, label printing and scanning |
| API | Node.js, Express 4, TypeScript, Joi | Sign-in, permissions, validation and business rules |
| Data | Supabase: PostgreSQL, Storage, Realtime | Records, files and change events |
| Quality | Vitest, Supertest, Karma, Jasmine, GitHub Actions | Tests and builds for the whole system |

### Access and security

| Role | Can do |
|---|---|
| `admin` | Manage assets, loans, licenses, files and profiles in the locations assigned to them |
| `super_admin` | Do the same in every location, and manage users and locations |

- The API checks the role and location on every protected request. Hiding a page in the web app is never the only protection.
- Passwords are hashed with Argon2. Sessions use expiring access tokens and a refresh cookie.
- License keys are left out of lists and only returned when a single license is opened.
- Edits to a record that someone else has just changed are refused instead of overwriting their work.

## Quick start

You need **Node.js 20.19 or later (or 22.12 or later)**, npm and a **Supabase project**.

**1. Get the code and install both parts**

```bash
git clone https://github.com/COPPSARY/aXentra.git
cd aXentra
npm ci --prefix backend
npm ci --prefix frontend
```

**2. Set up the database**

In the Supabase SQL editor, run [`schema.sql`](backend/migrations/schema.sql), then each `migration_*.sql` file in [`backend/migrations/`](backend/migrations/) in filename order.

For live updates, also turn on Supabase Realtime for the tables listed in [`tableConfig.ts`](backend/src/features/realtime/services/tableConfig.ts). The migrations only do this for the activity history.

**3. Connect the API to your project**

Follow [Configure the service](backend/README.md#2-configure-the-service). Then [create the first account](backend/README.md#5-create-the-first-account), because there is no public sign-up.

**4. Start the system**

Run each command in its own terminal, from the repository root:

```bash
npm run dev --prefix backend
```

```bash
npm start --prefix frontend
```

| Open | Address |
|---|---|
| Web app | `http://localhost:4200` |
| API documentation | `http://localhost:5000/api/docs` |
| API health check | `http://localhost:5000/health` |

## Project structure

```text
aXentra/
├── frontend/                 Web app
│   └── src/app/
│       ├── core/             Session, selected location, search, live updates
│       ├── features/         Pages for each area
│       └── shared/           Reusable components, layout, design tokens
├── backend/                  API
│   ├── migrations/           Database schema and changes
│   └── src/
│       ├── config/           Startup and permissions
│       ├── features/         Routes, rules and queries for each area
│       ├── shared/           Code used across features
│       └── docs/             API specification and module guides
├── docs/images/              Screenshots
└── .github/workflows/        Continuous integration
```

Both sides are organized by feature, so one area of the product is easy to follow from the page to the database:

| Area | Web app: `frontend/src/app/features/` | API: `backend/src/features/` | Endpoint |
|---|---|---|---|
| Assets | `assets/` | `assets/`, `assetTypes/`, `products/` | `/api/assets` |
| Loans | `assets/`, `public-loan/` | `assetLoans/` | `/api/loans` |
| Licenses | `licenses/` | `softwareLicenses/` | `/api/licenses` |
| Files | `files/` | `files/` | `/api/files` |
| Dashboard | `dashboard/` | `dashboard/` | `/api/dashboard` |
| People | `users/`, `profile/` | `users/`, `profiles/` | `/api/users`, `/api/profiles` |
| Locations | `location/` | `locations/` | `/api/locations` |
| Sign-in | `auth/` | `auth/` | `/api/auth` |

## Development

Run these from the repository root:

| Task | API | Web app |
|---|---|---|
| Start with live reload | `npm run dev --prefix backend` | `npm start --prefix frontend` |
| Run tests | `npm test --prefix backend` | `npm test --prefix frontend` |
| Build for production | `npm run build --prefix backend` | `npm run build --prefix frontend` |

### Making a change

Most features touch the whole system. Work from the data outward:

1. **Database:** add a migration in `backend/migrations/` and update `schema.sql`.
2. **API:** update the feature's validation, rules and queries, then its OpenAPI entry.
3. **Web app:** update the matching types, service and page.
4. **Tests:** cover the change on each side you touched.

Open one pull request with all of it. [CI](.github/workflows/ci.yml) checks, tests and builds both sides.

## Documentation

| Guide | Read it for |
|---|---|
| [API guide](backend/README.md) | Configuration, commands, access rules and production notes |
| [Web app guide](frontend/README.md) | Commands, pages, structure and conventions |
| [Onboarding](backend/ONBOARDING.md) | Making a first API change |
| [Module guides](backend/src/docs/markdown/) | The rules and endpoints of each module |
