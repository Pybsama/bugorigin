import { readFileSync } from "node:fs";
import { env, type Case, type Report, type Settings } from "../core/model";
const asset = (file: string) =>
	readFileSync(new URL(file, import.meta.url), "utf8");
export function spec(c: Case, cfg: Pick<Settings, "settle" | "mask">) {
	return [
		"import { test, expect } from 'playwright/test';",
		asset("./runtime.mjs"),
		"const scenario = " + JSON.stringify(c, null, 2) + ";",
		"test('recorded regression', async ({ browser }) => {",
		"  expect(browser.version()).toBe(scenario.browser);",
		"  const url = process.env.BUGORIGIN_URL;",
		"  if (!url || !/^http:\\/\\/(127\\.0\\.0\\.1|localhost):[0-9]+$/.test(url)) throw Error('Set BUGORIGIN_URL to the local origin');",
		"  const context = await browser.newContext(" + JSON.stringify(env) + ");",
		"  try {",
		"    const result = await exercise(await context.newPage(), url, scenario, " +
			JSON.stringify({ settle: cfg.settle, mask: cfg.mask, capture: false }) +
			");",
		"    expect(result.state, result.reason || 'Observed assertion mismatch: '+result.state).toBe('GOOD');",
		"  } finally { await context.close(); }",
		"});",
		"",
	].join("\n");
}
export function html(r: Report) {
	const data = JSON.stringify({
		report: r,
		test: spec(r.scenario, r.settings),
	}).replaceAll("<", "\\u003c");
	return (
		'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'"><title>BugOrigin · Investigation</title><style>' +
		asset("./studio.css") +
		'</style><div id="root"></div><script type="application/json" id="data">' +
		data +
		"</script><script>" +
		asset("./studio.js").replace(/<\/script/gi, "<\\\\/script") +
		"</script></html>"
	);
}
