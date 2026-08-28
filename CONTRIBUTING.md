# Contributing to ChainTrust

Thanks for your interest in contributing! Here's how to get started.

## Development Setup

1. Fork and clone the repo
2. Install prerequisites (see [README.md](./README.md#prerequisites))
3. Create a feature branch: `git checkout -b feat/my-feature`
4. Make your changes
5. Run tests: `cargo test` (contracts) and `pnpm test` (frontend)
6. Submit a pull request

## Commit Conventions

We use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` — new feature
- `fix:` — bug fix
- `docs:` — documentation only
- `chore:` — maintenance, CI, dependencies
- `refactor:` — code change that neither fixes a bug nor adds a feature
- `test:` — adding or updating tests

## Code Style

- **Rust**: Follow `cargo fmt` and `cargo clippy` defaults
- **TypeScript**: ESLint + Prettier (configured in frontend/)
- Keep PRs focused — one logical change per PR

## Questions?

Open a [GitHub Discussion](https://github.com/YOUR_ORG/chaintrust/discussions)
