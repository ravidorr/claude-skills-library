# Contributing

## Setup

```bash
nvm install && nvm use
{{PM_INSTALL}}
```

## Workflow

1. Branch from `main`.
2. Make changes. Hooks run lint on commit and the full suite on push; never bypass them.
3. Commit subjects start with a Jira key: `{{JIRA_PREFIX}}-123 - Message`.
4. If the PR changes `package.json`, `tsconfig.json`, `manifest.json`, or files under `src/`, `lib/`, `bin/`, `app/`, or `extension/`, update `CHANGELOG.md` and bump the version in `package.json` (one SemVer bump per PR).
5. Open a PR titled `<JIRA-KEY> - <ticket title>`, ready for review, not as a draft.

## Standards

- Strict ESLint, Stylelint, html-validate, and markdownlint must pass.
- Test coverage must be 100% (lines, functions, branches, statements). It is enforced on push and in CI; never lower the thresholds.
- UI changes use `/design-system` tokens and components.
- See [AGENTS.md](./AGENTS.md) for the full rule list.

## Release policy

When a PR or push to `main` changes `package.json`, `tsconfig.json`, `manifest.json`, or files under `src/`, `lib/`, `bin/`, `app/`, or `extension/`, CI runs the release gate: the package version must increase (SemVer) and `CHANGELOG.md` must have a section for that version with at least one bullet. PRs that only touch docs, tests, workflows, or tooling do not need a bump. Tagged releases (`vX.Y.Z`) must match `package.json` and have notes with at least one bullet, extracted from the changelog.
