import {
	copyFileSync,
	mkdirSync,
	readFileSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { Config, save, local, caseFile, type Settings } from "../core/model";
import { git, serve, worktree, restrictedEnv } from "../git/process";
import { hunt } from "../git/hunt";
import { record } from "../recorder";
import { spec, html } from "../reporter";

export async function port() {
	const server = createServer();
	await new Promise<void>((ok, fail) =>
		server.on("error", fail).listen(0, "127.0.0.1", ok),
	);
	const address = server.address();
	server.close();
	if (!address || typeof address === "string") throw Error("No port");
	return address.port;
}
export function history(dir: string) {
	mkdirSync(dir, { recursive: true });
	git(dir, "init", "-b", "main");
	git(dir, "config", "user.name", "Fieldwork Demo");
	git(dir, "config", "user.email", "demo@example.invalid");
	const commit = (msg: string) => {
		git(
			dir,
			"add",
			"--",
			"index.html",
			"price.js",
			"server.mjs",
			"catalog.json",
		);
		git(dir, "commit", "-qm", msg);
		return git(dir, "rev-parse", "HEAD");
	};
	for (const file of ["index.html", "price.js", "server.mjs"])
		copyFileSync(
			new URL("../examples/demo/" + file, import.meta.url),
			join(dir, file),
		);
	const prices = join(dir, "price.js"),
		source = readFileSync(prices, "utf8");
	const catalog = ["Studio One"];
	save(join(dir, "catalog.json"), catalog);
	const good = commit("Open the Fieldwork audio store");
	let introduced = "";
	for (let i = 2; i <= 36; i++) {
		if (i === 21) {
			save(
				prices,
				source.replace("subtotal - discount", "subtotal + discount"),
			);
			introduced = commit("Refactor checkout price adjustment");
		} else {
			const item =
				["Cable", "Stand", "Case", "Adapter", "Pad", "Strap", "Clip"][i % 7] +
				" " +
				Math.ceil(i / 7);
			catalog.push(item);
			save(join(dir, "catalog.json"), catalog);
			commit("Stock " + item);
		}
	}
	return {
		good,
		bad: git(dir, "rev-parse", "HEAD"),
		introduced,
		fix: () => {
			save(prices, source);
			return commit("Subtract the coupon discount at checkout");
		},
	};
}
async function verify(
	dir: string,
	cfg: Settings,
	source: string,
	signal: AbortSignal,
) {
	const runner = mkdtempSync(join(tmpdir(), "bo-test-"));
	try {
		const pw = dirname(
			createRequire(import.meta.url).resolve("playwright/package.json"),
		);
		mkdirSync(join(runner, "node_modules"));
		symlinkSync(pw, join(runner, "node_modules", "playwright"), "junction");
		save(join(runner, "cart.spec.mjs"), source);
		return await serve(dir, cfg, signal, async () => {
			const p = spawnSync(
				process.execPath,
				[
					join(pw, "cli.js"),
					"test",
					"cart.spec.mjs",
					"--workers=1",
					"--reporter=list",
				],
				{
					cwd: runner,
					windowsHide: true,
					env: { ...restrictedEnv(), BUGORIGIN_URL: cfg.url },
					encoding: "utf8",
					timeout: 45000,
				},
			);
			if (
				p.status === 1 &&
				p.stdout.includes("Observed assertion mismatch: BAD")
			)
				return "failed";
			if (p.status === 0 && p.stdout.includes("1 passed")) return "passed";
			throw Error(
				"Export test runner failed: " +
					(p.stdout + p.stderr).replaceAll(runner, "[runner]").slice(-700),
			);
		});
	} finally {
		rmSync(runner, { force: true, recursive: true, maxRetries: 4 });
	}
}
export async function demo(
	root: string,
	signal: AbortSignal,
	progress: (s: string) => void,
) {
	const folder = local(root, ".bugorigin/demo-" + Date.now());
	progress("Building 36 commits in a separate shop repository");
	const { good, bad, introduced, fix } = history(folder);
	const p = String(await port());
	const cfg = Config.parse({
		url: "http://127.0.0.1:" + p,
		start: ["node", "server.mjs", p],
		values: ["SAVE20"],
		capture: true,
		patch: true,
		settle: 160,
	});
	save(join(folder, "bugorigin.json"), cfg);
	save(join(folder, ".gitignore"), ".bugorigin/\nbugorigin.json\n");
	progress("Recording coupon checkout in Chromium");
	const { scenario, recording } = await serve(folder, cfg, signal, () =>
		record(
			cfg,
			signal,
			async (page) => {
				await page.getByText("More details").click();
				await page.getByText("Close", { exact: true }).click();
				await page.getByTestId("cart").click();
				await page.getByTestId("code").click();
				await page.getByTestId("code").fill("SAVE20");
				await page.getByRole("button", { name: "Apply" }).click();
				return { kind: "text", target: "testid=total", expected: "$96.00" };
			},
			true,
		),
	);
	save(caseFile(folder, "cart"), scenario);
	const r = await hunt({
		root: folder,
		cfg,
		c: scenario,
		good,
		bad,
		id: "demo",
		signal,
		progress,
		trust: true,
		recording,
	});
	save(local(root, ".bugorigin/runs/demo.json"), r);
	if (r.found !== introduced)
		throw Error("Demo boundary not confirmed: " + r.note);
	save(caseFile(folder, "minimal"), r.scenario);
	const test = spec(r.scenario, cfg);
	save(local(root, ".bugorigin/cart.spec.mjs"), test);
	progress("Running unchanged exported Playwright spec on BAD");
	const before = await verify(folder, cfg, test, signal);
	const fixed = fix();
	progress("Running the same spec on the repair");
	const after = await worktree(folder, fixed, (dir) =>
		verify(dir, cfg, test, signal),
	);
	if (before !== "failed" || after !== "passed")
		throw Error("Repair proof failed");
	const report = { ...r, proof: { before, after, fixed } };
	save(local(root, ".bugorigin/runs/demo.json"), report);
	save(local(root, ".bugorigin/demo.html"), html(report));
	progress(
		"Confirmed " +
			introduced.slice(0, 8) +
			"  •  test failed before and passed after",
	);
	return {
		folder,
		found: r.found,
		parent: r.parent,
		original: r.original,
		minimal: r.scenario.steps.length,
		before,
		after,
		report: ".bugorigin/demo.html",
	};
}
