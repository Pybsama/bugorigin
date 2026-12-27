# Contributing

Start with Node 26, Git and pnpm 11.25.0. Install with `pnpm install --frozen-lockfile` and `pnpm exec playwright install chromium`. Run `pnpm format`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, then `pnpm e2e`. Tests exercise the built reporter, so build first. The demo creates a disposable repository and takes a few minutes on Windows.

Keep PRs narrow. Document public behavior changes and provide a failing synthetic case. Preserve the distinction between a mismatched assertion and a failed setup. Exercise interruption and cleanup if changing process lifetime. Do not submit customer recordings, private diffs, tokens or local paths.

See [starter tasks](ROADMAP.md) and [security](SECURITY.md). Contributions are under the MIT license.
