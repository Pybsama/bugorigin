# Security policy

Only use synthetic data in a disposable local environment. Review bugorigin.json, the case, Git configuration, build tooling, dependencies and **all** revisions before passing --trust. Processes run with your OS permissions and can read files, access the network and change other repositories. Fresh checkouts, a limited environment and loopback routing are not security boundaries. Without trust, project commands are refused.

For third-party code, provision an isolated disposable VM with no shared folders, host credentials, mounted sockets or unrestricted network access. Copy only the reviewed inputs inside. Do not run untrusted revisions on your host. This release has no managed sandbox.

Recordings omit cookies, headers, raw console logs, query strings and stacks. Input requires an exact allowlist match. Selectors, literals, paths, fixtures, Git patches and screenshots can still disclose data. Pattern filters and input masks are fallible. Capture and patch are off by default. Keep .bugorigin/ and bugorigin.json out of Git. Review exports manually before sharing. Only open trusted HTML reports. The MCP server is a local tool for trusted clients. Disable writes and execution by omitting --trust.

Use GitHub private vulnerability reporting when enabled, or contact the maintainer privately through GitHub. If unavailable, open a public issue asking for a private channel without technical details. Include versions, impact and a synthetic reproducer privately. No secrets or production evidence.
