import { it, expect } from "vitest";
import { chromium } from "playwright";
import { editor } from "../packages/recorder/editor";
import { Scenario, Config, type Report } from "../packages/core/model";
const { html, spec } = await import(
	new URL("../dist/api.mjs", import.meta.url).href
);
import { record } from "../packages/recorder";
import { serve } from "../packages/git/process";
import { port } from "../packages/cli/demo";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
it("saves an explicit expectation through the browser editor", async () => {
	const b = await chromium.launch();
	try {
		const page = await b.newPage();
		const choice = editor(page, []);
		await expect.poll(() => b.contexts()[1]?.pages().length).toBe(1);
		const panel = b.contexts()[1].pages()[0];
		await panel.getByLabel("Locator").fill("testid=total");
		await panel.getByLabel("Expected text").fill("$96.00");
		await panel.getByRole("button", { name: "Save recording" }).click();
		expect(await choice).toEqual({
			kind: "text",
			target: "testid=total",
			expected: "$96.00",
		});
	} finally {
		await b.close();
	}
}, 15000);
it("keeps passwords, cookie, URL query, logs and non-allowlisted text out of exported evidence", async () => {
	const root = mkdtempSync(join(tmpdir(), "bo-private-"));
	const p = String(await port()),
		signal = new AbortController().signal;
	const cfg = Config.parse({
		url: "http://127.0.0.1:" + p,
		start: ["node", "app.mjs", p],
		values: ["DEMO"],
	});
	writeFileSync(
		join(root, "app.mjs"),
		`import{createServer}from'node:http'
 createServer((req,res)=>{res.setHeader('content-type','text/html');res.setHeader('set-cookie','key=neverCookie');res.end('<input type=password id=p><input id=x><input id=y><script>history.pushState(null,"","/cart?q=neverQuery");throw Error("neverLog")</script>')}).listen(+process.argv[2],'127.0.0.1')`,
	);
	try {
		const data = await serve(root, cfg, signal, () =>
			record(
				cfg,
				signal,
				async (page) => {
					await page.locator("#p").fill("neverPassword");
					await page.locator("#x").fill("neverInput");
					await page.locator("#y").fill("DEMO");
					return { kind: "url", path: "/cart" };
				},
				true,
			),
		);
		const c = Scenario.parse(data.scenario);
		expect(c.steps.some((s) => s.action === "fill" && s.value === "DEMO")).toBe(
			true,
		);
		expect(data.recording.errors).toBe(1);
		const r: Report = {
			...data,
			id: "check",
			created: "",
			original: c.steps.length,
			history: [],
			rows: [],
			good: "",
			bad: "",
			candidates: [],
			note: "",
			phase: "test",
			settings: cfg,
		};
		expect(JSON.stringify(r) + html(r) + spec(c, cfg)).not.toMatch(
			/never(?:Password|Input|Cookie|Log|Query)/,
		);
	} finally {
		rmSync(root, { recursive: true, force: true, maxRetries: 4 });
	}
}, 20000);
