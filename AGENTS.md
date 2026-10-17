# Repository Guidelines

## Project Structure & Module Organization
`src/` holds the front-end: `main.tsx` boots React, `App.tsx` wires routing, and `App.css`/`index.css` hold shared state. Organize UI bits under `src/components`, reusable logic under `src/hooks`, integration helpers under `src/integrations`, shared utilities under `src/lib`, and the composed pages under `src/pages`. Static supply is in `public/`, and the `supabase/` directory keeps migration/seed definitions.

The backend lives in `server/`: an Express API (CommonJS, `server/index.js`, default port 8081) with its JSON state repositories in `server/data/`. The Python video-analysis pipeline is in `tools/no_helmet_analysis/`, model weights go in `models/` (`*.pt` is gitignored), the API contract is `docs/openapi.json`, Playwright end-to-end tests are in `tests/e2e/`, and container/remote-deploy artefacts are `Dockerfile.frontend`, `Dockerfile.backend`, `docker-compose.yml`, and `deploy/`.

## Build, Test, and Development Commands
- `npm install` – hydrate `node_modules` before running anything (the project uses npm; `package-lock.json` is the lockfile).
- `npm run dev` – launches Vite’s dev server on port 8080 with hot reload (`lovable-tagger` runs in development mode only).
- `npm run build` – produces a production bundle for deployment.
- `npm run build:dev` – compiles with the development mode settings if you need faster builds for manual QA.
- `npm run preview` – runs `vite preview` so you can verify the production bundle locally.
- `npm run lint` – enforces the ESLint + TypeScript config used in the repo; fix violations before pushing.
- `npm test` – runs the backend and frontend suites (`npm run test:server` + `npm run test:frontend`).
- `npm run test:e2e` – runs the Playwright suite in `tests/e2e/` against a dev server on `127.0.0.1:4173`.
- `npm run validate:api-contract` / `npm run check:api-types` – check `docs/openapi.json` and that `src/lib/apiContract.ts` is regenerated from it.

## Coding Style & Naming Conventions
Sources are TypeScript/TSX with two-space indentation. Keep React components in `PascalCase`, hooks/utility functions in `camelCase`, and use the `@/*` path alias defined in `tsconfig` when referencing anything inside `src/`. Follow ESLint’s opinionated rules (see `eslint.config.js`) and re-run `npm run lint` after renaming files. Tailwind classes target the `src/components/ui` family exported through the custom shadcn UI layer.

## Testing Guidelines
Run `npm test` and `npm run build` before pushing; add `npm run test:e2e` when a change touches UI flows.
- Backend tests use the Node test runner (`node --test`) and sit next to the code as `server/*.test.js`.
- Frontend tests live in `src/test/` as `*.test.ts`/`*.test.tsx` and export a `run()` function. They are loaded by `tools/run-frontend-tests.mjs`, so add every new frontend test module to its `testModules` list or it will not run.
- The Python pipeline has `unittest` tests in `tools/no_helmet_analysis/test_pipeline.py`. Run them as a module from the repo root, e.g. `.venv-analysis/bin/python -m unittest tools.no_helmet_analysis.test_pipeline` (running the file directly fails on the `tools.` import).

Document your manual testing steps on the PR if the change affects visual flows.

## Commit & Pull Request Guidelines
Write descriptive, present-tense commits (e.g., `feat: add fleet chart`). Mention related GitHub issue numbers in commit and PR summaries. PRs should include (1) a short description, (2) testing steps, and (3) screenshots or recording links if you touched the UI.

## Configuration & Deployment Tips
Secrets live in gitignored env files; never commit them. The frontend reads `.env` (`VITE_*`), the backend loads `.env` from its working directory via `dotenv` (`server/.env` when started with `npm --prefix server`), and Docker Compose uses `.env.production`. Start from `.env.example`, `server/.env.example`, and `.env.production.example`. Deployment is Docker Compose on the server, driven by `deploy/deploy_remote.sh` (git checkout of the chosen ref, then `docker compose build` and `up -d`); `server/data`, `runtime-analysis`, and `models/` are kept in a persistence path outside the release folder. Locally, `runtime-analysis/` is gitignored but every run folder in it is referenced by `server/data/analysis-history.json`, and uploaded videos are referenced by `server/data/media-sources.json` — do not delete them without updating those files. Keep any Supabase adjustments tightly scoped within `supabase/` and rerun `npm run build` after updating SQL or migration files to ensure the front-end consumes the new schema.
