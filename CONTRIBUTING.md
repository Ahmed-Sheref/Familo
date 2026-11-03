# Contributing to FAMILO

Bug reports, documentation improvements, and focused pull requests are welcome.

## Local setup

Follow [the README](README.md#getting-started) to install dependencies, configure `.env`, and start a development replica set. Run commands from the repository root so npm uses the shared workspaces and lockfile.

Create a branch for your change and keep pull requests focused on one problem. Describe the current behavior, intended result, and how you verified the change. For UI changes, include screenshots in Arabic and English when relevant.

## Conventions

- Use TypeScript and the existing domain modules. See [the code map](docs/CODE-STRUCTURE.md).
- Use four-space indentation and Allman braces for functions and control flow. Run `npm run format`; dprint formats code and Prettier formats styles and Markdown.
- Keep Arabic and English translations aligned and verify RTL/LTR behavior on mobile.
- Preserve owner scoping, transactional writes, idempotency, and audit history when changing business operations. Read [the business rules](docs/BUSINESS-RULES.md).
- Add regression coverage when behavior changes. Use disposable test data and databases.
- Keep credentials, student records, database files, backups, build output, and test artifacts out of commits. `.env.example` should contain safe placeholders only.

## Before opening a pull request

```bash
npm run format:check
npm run check
npm test
npm run build
```

Run the relevant browser workflows with `npm run test:e2e -- <spec-file>` when changing UI or end-to-end behavior. See [testing](docs/TESTING.md) for setup.

Bug reports should include reproduction steps, expected and actual behavior, and relevant environment details. Remove credentials and personal data from logs and screenshots. Report suspected security issues privately to the maintainer through a private contact channel rather than posting exploit details in a public issue.
