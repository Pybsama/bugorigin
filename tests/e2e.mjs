import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const cwd = mkdtempSync(join(tmpdir(), "bo-e2e-"));
const cli = resolve("dist/cli.mjs");
const command = (...args) =>
	JSON.parse(
		execFileSync(process.execPath, [cli, ...args, "--json"], {
			cwd,
			encoding: "utf8",
			timeout: 600000,
		}),
	);
try {
	const demo = command("demo");
	assert.equal(demo.original, 6);
	assert.equal(demo.minimal, 3);
	assert.equal(demo.before, "failed");
	assert.equal(demo.after, "passed");
	const history = execFileSync("git", ["rev-list", "--reverse", "HEAD"], {
		cwd: demo.folder,
		encoding: "utf8",
	})
		.trim()
		.split("\n");
	assert.equal(history.length, 37);
	assert.equal(demo.found, history[20]);
	assert.equal(demo.parent, history[19]);
	const file = command("report", "demo").file;
	assert.ok(!readFileSync(file, "utf8").includes(cwd));
	const b = await chromium.launch();
	try {
		const p = await b.newPage();
		await p.goto(pathToFileURL(file).href);
		await p.getByText("Pixel diff", { exact: true }).click();
		await p.getByText(/[1-9].*changed pixels/).waitFor();
		await p.getByText("Overlay", { exact: true }).click();
		await p.getByLabel("Blend").fill("45");
		await p.getByText("Light theme", { exact: true }).click();
		await p.getByText("Export", { exact: true }).click();
		const [dl] = await Promise.all([
			p.waitForEvent("download"),
			p.getByText("Playwright test", { exact: true }).click(),
		]);
		assert.equal(
			readFileSync(await dl.path(), "utf8"),
			readFileSync(join(cwd, ".bugorigin/cart.spec.mjs"), "utf8"),
		);
	} finally {
		await b.close();
	}
	const client = new Client({ name: "e2e", version: "1" });
	try {
		await client.connect(
			new StdioClientTransport({
				command: process.execPath,
				args: [cli, "mcp"],
				cwd,
			}),
		);
		assert.equal((await client.listTools()).tools.length, 6);
		const r = await client.callTool({
			name: "get_report",
			arguments: { name: "demo" },
		});
		assert.equal(JSON.parse(r.content[0].text).found, demo.found);
		assert.doesNotMatch(r.content[0].text, /SAVE20|base64|price.js/);
	} finally {
		await client.close();
	}
	console.log(
		"PASS 36 revisions, exact boundary, 6 → 3 actions, unchanged red/green spec, Studio, MCP",
	);
} finally {
	rmSync(cwd, { recursive: true, force: true, maxRetries: 4 });
	assert.ok(!existsSync(cwd));
}
