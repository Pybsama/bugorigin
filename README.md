# BugOrigin

**Record a browser bug, find the Git revision where it started, and keep a Playwright test that proves the repair.** Supply the expected behavior once. BugOrigin checks both endpoints, removes unnecessary actions and replays the case in fresh worktrees. Local execution, MIT license, no account, analytics or AI service.

[Русский](README.ru.md) · [Watch MP4](docs/media/demo.mp4) · [Download the interactive HTML report](docs/site/index.html) · [How it works](docs/guide.md) · [Security](SECURITY.md)

![Real CLI output and the resulting checkout investigation, accelerated](docs/media/demo.gif)

The recording above comes from a seeded 36-commit shop. A 20% discount changed a $120 order to **$144** instead of **$96**. Six recorded actions shrank to three. Chromium verified the parent and the first bad revision twice each. The unchanged spec failed before the repair and passed afterward. [Read the evidence](docs/checkout.md).

## Quick start

Use Node.js 26 LTS, Git and pnpm 11.25.0. From the extracted source tree, run

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm exec playwright install chromium
node dist/cli.mjs doctor
node dist/cli.mjs demo
```

Open **.bugorigin/demo.html** in a browser. The demo creates its own repository under .bugorigin and never changes your current branch. A Windows run can take several minutes. Each run has new commit IDs.

To install the prepared npm archive locally, put it in a clean directory and run

```sh
npm install --no-save ./bugorigin-0.1.0.tgz
npx --no-install playwright install chromium
npx --no-install bugorigin demo
```

No registry release is required. [More installation and CI options](docs/guide.md).

## Hunt in your own repository

Use a **trusted** Node project with a cleanly startable server, deterministic test data and a known working ancestor. Review historical commands and dependencies before allowing execution. Worktrees share host permissions. Keep `.bugorigin/` and `bugorigin.json` out of Git.

With the CLI on PATH (`npm install -g ./bugorigin-0.1.0.tgz` or use the absolute path to the built CLI), run `bugorigin init`. Edit the generated file, for example

```json
{
  "url": "http://127.0.0.1:3000",
  "start": ["node", "server.mjs"],
  "values": ["SAVE20"],
  "capture": true,
  "patch": true
}
```

```sh
bugorigin record cart --trust
bugorigin replay cart --trust
bugorigin hunt --good v1.2.0 --bad HEAD --case cart --trust
bugorigin report cart
bugorigin export cart-min --format playwright
```

Use a real known-good ref in place of v1.2.0. Reproduce the issue and return to the **BugOrigin Recorder** tab to define a check. A failing replay deliberately exits 1. Hunt automatically minimizes. Use `bugorigin minimize cart --good v1.2.0 --bad HEAD --trust` for reduction alone. Open `.bugorigin/cart.html` to inspect the result.

## What counts as evidence?

| Observation | Verdict |
| --- | --- |
| The explicit check passes consistently | GOOD |
| A stable mismatch matches the failing endpoint | BAD in the hunt |
| A build, action, required response or target is unavailable | SKIP |
| Attempts disagree, a different failure occurs, or attribution is ambiguous | INCONCLUSIVE |

Binary search assumes a single transition. A confirmed boundary identifies a revision. The diff suggests lines to inspect. A skip-only interval or merge history can prevent attribution. Screenshots, patches, literals and test fixtures can contain sensitive data. Use disposable synthetic inputs. Read [security guidance](SECURITY.md) before enabling capture or sharing output.

## Explore

- [CLI, JSON schema, API, MCP, Codex and Claude Code](docs/guide.md)
- [Design choices and related projects](docs/design.md)
- [Evidence and before/after screenshots](docs/checkout.md)
- [Contribute](CONTRIBUTING.md) · [Roadmap and starter tasks](ROADMAP.md) · [MIT](LICENSE) · [Notices](NOTICE.md)

Local validation used Windows, Node 26.14, Git 2.56 and Chromium 161. The CI matrix includes Linux, macOS and Windows. See actual workflow results for hosted status.
