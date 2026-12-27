# How a 20% discount added $24

A new shopper opens the bag and enters SAVE20. The store says the coupon applied. The button works, the response succeeds and no exception is necessary. A check for a success message would pass while the final price is wrong.

This is a deliberately seeded checkout exercise, not a customer incident. The 25-second recording shows a real run with elapsed waits shortened. Generated SHA values identify this particular run.

![Browser evidence from the seeded checkout](media/overview.png)

## Start with an observable contract

For one $120 item and free shipping, we expect the total to read $96.00. The broken application renders $144.00. We chose the total as the check and permitted only one synthetic value, SAVE20.

The browser initially recorded opening a product detail dialog, closing it, opening the bag, focusing the input, filling it and applying the code. Deleting the first two clicks worked on both endpoints. Deleting the focus click did too. Removing the coupon entry left both versions wrong, so that edit was rejected. Removing the action that opened the bag made the next target unavailable. That trial could not establish a regression.

## Reduce before searching

Ten candidate reductions yielded a three-action case. Git checked five interior revisions across a 36-commit history, in addition to the two endpoints.

| Revision | Result |
| --- | --- |
| 10b2c59c | GOOD endpoint |
| ee5d15b9 | BAD endpoint |
| 77536458 | GOOD |
| 2b257c74 | BAD |
| 71a59d71 | BAD |
| 495b22b2 | GOOD |
| 0fc53808 | BAD |

The final pair reproduced in two new contexts per revision. The boundary was commit 21. Fifteen later catalog updates were unrelated.

![Price calculation patch and minimized actions](media/patch.png)

The diff changed subtraction to addition. In a real project, several changes might coexist in the same commit, so the patch is a lead. Here the demo reversed just that edit in a new commit, 062f1072. The exact same Playwright spec failed with the requested mismatch before the repair and passed afterward.

To reproduce, build the CLI and run `node dist/cli.mjs demo`. Open the [standalone report](site/index.html) locally to explore the graph, overlay and pixel comparison. The [generator](../packages/cli/demo.ts) independently verifies the discovered revision against the seeded one.
