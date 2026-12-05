# Working agreements

## Repository and GitHub access

- Publish this project to `https://github.com/mohammadrezanamjoo/Automatic-Job-Search.git`.
- Use the Git credential helper already configured on the current machine. Do not copy personal access tokens into this repository, remote URLs, source files, logs, or chat messages.
- Keep `.env`, databases, backups, generated build files, test artifacts, and private credentials out of commits. `.env.example` contains placeholders only.
- Fetch and inspect the remote before pushing. Preserve existing remote history; do not force-push without explicit authorization.

## Validation

- Run `bash .ci/test.sh` for syntax checks, frontend checks, backend and catalog tests, production build, and the dependency audit.
- Run `npm run test:e2e` when changing the interface or its workflows; build the frontend first.
- Paid DeepSeek requests must not be used in ordinary automated tests. Use injected test providers. Live smoke searches must obey the saved request and token limits.
- Keep English and Persian catalogs synchronized, including interpolation placeholders and RTL/LTR behavior.

## Production

- The VPS deployment lives in `/opt/jobradar` and uses `compose.public.yaml`. Never overwrite the production `.env` or database volume during code updates.
- Preserve application states and notes when updating search preferences or discovery logic.
- Web search request limits and optional model token limits are separate. Never automatically retry paid provider requests or mutating API calls.
