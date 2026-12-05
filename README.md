# TestrisBattle
1v1 tetris game with special powers that you can obtain with points

**Live app:** https://testrisbattle.onrender.com

## Project structure

- `backend/` — Express + Socket.IO API and realtime match server (port 8000).
- `frontend/` — Angular 21 + Phaser client (port 4200).
- `e2e/` — Playwright end-to-end tests, runnable as plain Playwright specs or as Cucumber (BDD) features.

## Production build (pre-deploy)

These are the commands to build and run the app the way it runs in production
(optimized output, no dev server), i.e. what you do right before deploying. The
live deployment at https://testrisbattle.onrender.com is built this way.

### Backend

From `backend/`:

```bash
npm install
npm run build        # compiles TypeScript to dist/
npm start            # runs node dist/backend/src/server.js
```

The server reads configuration from environment variables (a `.env` file in
`backend/`, or the host's env in production). Required: `JWT_SECRET`,
`SEED_ADMIN_PASSWORD`, `SEED_USER_PASSWORD`, `MONGODB_URL`. Optional:
`PORT` (default `8000`), `NODE_ENV` (set to `production`), `CORS_ORIGIN`
(comma-separated allowed origins; must include the frontend's URL), and the
`AWS_*` variables for S3-backed profile pictures/backgrounds. See
`backend/.env.example`.

### Frontend

From `frontend/`:

```bash
npm install
npm run build        # production build (optimized, hashed assets)
```

The build output is static files in `frontend/dist/frontend/browser/`. Serve them
with any static host (the deployment serves them as a static site). To preview the
production build locally, serve that folder with a static server, e.g.:

```bash
npx http-server dist/frontend/browser -p 4200
```

Make sure the frontend is built pointing at the deployed backend URL (the API base
is generated at build time by `npm run env`, which runs automatically before
`build`).

## Running the E2E tests

The E2E suite drives a real browser against running servers; it does **not** start them for you.

### 1. Prerequisites (once)

- Start the backend: from `backend/`, run `npm run dev` (serves the API on port 8000).
- Start the frontend: from `frontend/`, run `npm start` (serves the app on port 4200).
- Make sure the admin account used by the tests exists in the database (see the backend seed). Its credentials must match `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` below.
- Install dependencies and browsers: from `e2e/`, run `npm install` then `npx playwright install chromium`.
- Create `e2e/.env.e2e` based on `e2e/.env.e2e.example`:

  ```ini
  E2E_APP_URL=http://localhost:4200
  E2E_API_URL=http://localhost:8000/api
  E2E_ADMIN_EMAIL=admin@tetris.test
  E2E_ADMIN_PASSWORD=ADMIN1234
  ```

> Note: the matchmaking queue is in memory, so the multiplayer scenarios expect an isolated backend with no other players queued.

### 2. Run the BDD (Cucumber) tests

From `e2e/`:

```bash
npm run test:e2e:bdd
```

This runs the `features/**/*.feature` scenarios with their step definitions in `steps/`.

To see which steps a feature maps to without executing the browser (useful for checking wiring):

```bash
npx cucumber-js --config cucumber.cjs --dry-run
```

### 3. Run the plain Playwright tests

From `e2e/`:

```bash
npm run test:e2e:playwright
```

An HTML report is generated; open it with `npx playwright show-report`.

## Running the frontend unit tests

The frontend uses Angular's `@angular/build:unit-test` builder, which runs on **Vitest**.

From `frontend/`:

```bash
# Watch mode (re-runs on file changes)
npm test

# Single run with a coverage report
npm run test:coverage
```

`npm run test:coverage` is equivalent to:

```bash
ng test --coverage --watch=false
```

### Coverage report (unified HTML)

The terminal prints a per-file text table. For a single browsable report (overall
summary plus clickable per-file drill-down), the `html` reporter is enabled in
`angular.json` (`test` target, `coverageReporters: ["text", "html"]`).

After running coverage, open:

```
frontend/coverage/frontend/index.html
```

To change or add formats (e.g. `lcov` for CI tools), edit `coverageReporters` in
`angular.json`. Available reporters: `html`, `lcov`, `lcovonly`, `text`,
`text-summary`, `cobertura`, `json`, `json-summary`.

### Coverage tooling

Coverage is produced by the Vitest V8 provider, `@vitest/coverage-v8`. It is listed in `frontend/package.json` under `devDependencies`; if it is missing from `node_modules`, install it from `frontend/`:

```bash
npm install
# or, explicitly:
npm install --save-dev @vitest/coverage-v8
```