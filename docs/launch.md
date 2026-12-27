# Launch drafts · review before posting

Attach the [actual demo](media/demo.mp4), [portrait clip](media/vertical.mp4) or [social image](media/social.png). No posts have been scheduled.

## GitHub About

Record a browser regression, shrink it on two revisions, bisect Git and export a Playwright test. Local TypeScript CLI and offline reports.

Topics: playwright, git, git-bisect, debugging, regression-testing, browser-automation, developer-tools, typescript, delta-debugging, test-automation, mcp, open-source

## Show HN

**Show HN: BugOrigin – shrink a browser repro on two revisions and bisect Git**

https://github.com/monktelegramov/bugorigin

I wanted a browser bug report that could answer two questions. Which commit changed this behavior? Can we keep a test that catches it next time?

BugOrigin records a local Chromium session. You supply one expectation. Each proposed reduction must still pass on the good version and reproduce the same mismatch on the bad version. Then Git bisect picks revisions and the tool checks the boundary again.

The demo plants an arithmetic mistake in a 36-commit store. It runs the exported Playwright test before and after a repair. The first release targets trusted Node projects. I'd like feedback on hard cases, particularly unstable data, expensive builds and gaps caused by untestable commits.

## Reddit · r/QualityAssurance or r/webdev

**What makes a browser repro safe to minimize?**

I built BugOrigin, an MIT tool for turning local browser actions into a Git investigation. The interesting failure in my sample checkout was a shorter case that failed on both revisions. Removing the coupon entry still produced a wrong total. A naive minimizer might accept that change and lose the original bug.

I now check both endpoints and the failure signature before accepting a reduction. The repo includes the recorded demonstration, a test export and the limits of this approach. How do you handle application state between historical builds? https://github.com/monktelegramov/bugorigin

Check community self-promotion rules before choosing a single relevant forum.

## Dev.to

**Why I run a browser repro on two commits before removing a click**

The bug looked simple. A coupon turned a $120 order into $144. The tricky part was deciding which actions mattered. A shorter script that also got the wrong total was easy to generate. A shorter script that distinguished the two versions was much more useful.

In this walkthrough I use a synthetic store and show the actual bisection trace, the three surviving actions and the unchanged test that verified the repair. https://github.com/monktelegramov/bugorigin/blob/main/docs/checkout.md

Tags: testing, git, playwright, opensource

## X

A $120 checkout. A 20% coupon. A $144 total.

BugOrigin cut a seeded browser repro from 6 actions to 3, found the bad revision in 36 commits and ran the same Playwright test before and after the fix.

Local, MIT. Try the demo → https://github.com/monktelegramov/bugorigin

## TikTok · caption and voiceover draft

**A coupon that raises the price?**

This store says the discount worked, but look at the total. I recorded the checkout and asked for $96. BugOrigin removed the extra clicks, replayed both versions and narrowed 36 commits to this change. Someone added the discount. Reverse that edit, rerun the same test and it passes. This is a reproducible demo you can run locally.

Caption: A seeded checkout bug, real Git history and one unchanged Playwright test. #Playwright #Git #Debugging #OpenSource

## Contributor invitations

Use the three scoped tasks in [ROADMAP.md](../ROADMAP.md) for individual good first issues. Include acceptance criteria and an invitation to discuss scope before implementation.
