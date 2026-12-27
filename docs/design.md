# Design and prior art

The useful unit of work here is a **pair of observations**. A shorter browser sequence that fails on every revision is a poor witness. The minimizer needs the same mismatch on the known broken version and a pass on the known working version.

| Related tool | Useful starting point |
| --- | --- |
| [StepStitch](https://github.com/CyKiller/stepstitch) | Privacy-oriented evidence for turning reported bugs into runnable tests |
| [PixelBisect](https://devpost.com/software/pixelbisect) | Finding visual changes in history through browser captures |
| [Piwi](https://piwitests.dev/features/fix-plans.html) | Playwright run history, reproduction and bisection workflows |
| [Playwright codegen](https://playwright.dev/docs/codegen) | Recording browser actions and selecting locators |
| [Git bisect](https://git-scm.com/docs/git-bisect) | Revision selection, good/bad and skip semantics |

BugOrigin focuses on reducing a newly recorded sequence against two endpoints, checking a specific failure signature throughout the search and exporting the same observation logic. It does not claim that recording, visual comparison or Git bisection are unique inventions.

## Data flow

1. **packages/recorder** injects a page listener in a new Chromium context. A separate editor collects the user's explicit check. Only permitted input literals cross the binding. Playback uses a new context per attempt.
2. **packages/core** defines the strict Zod schema, the observation engine and delta debugging. A SHA-256 digest of the check and its observed value distinguishes different failures. The export includes a compiled copy of this same engine. The minimizer removes contiguous chunks and refines granularity down to individual actions. It seeks a 1-minimal witness under the chosen checks, without a global optimality guarantee.
3. **packages/git** creates disposable linked checkouts. Git selects midpoint revisions in an independent no-checkout bisect session. The remaining set is computed from the current bad revision excluding known good ancestors. Skips can leave multiple candidates. Any merge inside the original interval prevents a confirmed result. A new pair of probes checks the candidate and its parent.
4. **packages/reporter** embeds a local Vite/React bundle from **apps/studio**, sanitized JSON and a standalone test in an offline HTML file. The report never needs a running server. The dashboard compares imported JSON metadata. A scenario edit produces a draft to replay separately.
5. **packages/cli** orchestrates commands and the optional stdio interface. The demo builds synthetic history from **examples/demo**, independently checks the answer, then runs the same generated test twice.

The package is built at the workspace root with pinned pnpm dependencies. Runtime state stays in the project directory and OS temp storage. The evidence model and limitations are documented in [the guide](guide.md).
