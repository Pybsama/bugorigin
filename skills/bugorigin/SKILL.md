---
name: bugorigin
description: Investigate a reproducible browser regression in a local Node Git checkout with BugOrigin, or recheck a repair against an existing case. Use for behavioral Git bisection and Playwright case export.
---

Use the project's local BugOrigin CLI or its stdio MCP server. Keep source, screenshots, patches and input values local. Report verdicts and relative artifact paths.

- Establish a user-defined expectation and a known working ancestor. Use a recorded case or import synthetic JSON through import_case. Never infer the oracle from the broken screen.
- Review bugorigin.json, historical scripts and revisions with the owner before enabling host execution. A worktree does not contain untrusted code. Use an isolated disposable environment when trust is uncertain.
- Call replay, then hunt with approved full commit IDs. Check get_report for endpoint, parent and candidate evidence. On SKIP or INCONCLUSIVE explain the uncertainty and stop attribution. A patch alone cannot prove a particular line caused the failure.
- On confirmation, use export_test with the reduced case name ending in -min. After a requested repair, use verify_fix on the same case and report the observed result. Do not silently modify the expectation, publish code or upload evidence.
