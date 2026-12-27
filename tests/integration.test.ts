import { it, expect, afterEach } from "vitest";
import {
	mkdtempSync,
	writeFileSync,
	readFileSync,
	rmSync,
	readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { port } from "../packages/cli/demo";
import { git, serve, worktree } from "../packages/git/process";
import { hunt } from "../packages/git/hunt";
import { Config, type Case } from "../packages/core/model";
import { replay } from "../packages/recorder";
const dirs: string[] = [];
function temp() {
	const d = mkdtempSync(join(tmpdir(), "bo-it-"));
	dirs.push(d);
	return d;
}
afterEach(() => {
	for (const d of dirs.splice(0))
		rmSync(d, { force: true, recursive: true, maxRetries: 4 });
});
const fixture =
	"import {createServer} from 'node:http';let i=0;createServer((req,res)=>{res.setHeader('content-type','text/html');res.end('<div id=total>'+(req.url==='/test'?++i%2:0)+'</div><script>console.error(\"secretUnique\");fetch(\"/ping\")</script>')}).listen(+process.argv[2],'127.0.0.1')";
async function setup() {
	const root = temp(),
		p = String(await port());
	writeFileSync(join(root, "server.mjs"), fixture);
	const cfg = Config.parse({
		url: "http://127.0.0.1:" + p,
		start: ["node", "server.mjs", p],
		settle: 120,
		timeout: 5000,
	});
	return { root, cfg };
}
it("detects actual flakiness, missing targets and a fixture without capturing logs", async () => {
	const { root, cfg } = await setup();
	const browser = await chromium.launch();
	const signal = new AbortController().signal;
	try {
		const c: Case = {
			version: 1,
			browser: browser.version(),
			start: "/test",
			steps: [],
			fixtures: [],
			check: { kind: "text", target: "css=#total", expected: "1" },
		};
		await serve(root, cfg, signal, async () => {
			const r = await replay(browser, c, cfg, signal);
			expect(r.state).toBe("INCONCLUSIVE");
			expect(JSON.stringify(r)).not.toContain("secretUnique");
			expect(
				(
					await replay(
						browser,
						{
							...c,
							check: { kind: "text", target: "css=#absent", expected: "no" },
						},
						cfg,
						signal,
					)
				).state,
			).toBe("SKIP");
			expect(
				(
					await replay(
						browser,
						{
							...c,
							fixtures: [{ path: "/ping", status: 201, body: "{}" }],
							check: { kind: "status", path: "/ping", status: 201 },
						},
						cfg,
						signal,
					)
				).state,
			).toBe("GOOD");
		});
	} finally {
		await browser.close();
	}
}, 30000);
it("fails closed, handles a build error, preserves dirty files and cleans the worktree", async () => {
	const { root, cfg } = await setup();
	git(root, "init", "-b", "main");
	git(root, "config", "user.name", "Tests");
	git(root, "config", "user.email", "test@example.invalid");
	const f = join(root, "tracked");
	for (const v of ["one", "two"]) {
		writeFileSync(f, v);
		git(root, "add", ".");
		git(root, "commit", "-qm", v);
	}
	writeFileSync(f, "dirty");
	const before = git(root, "status", "--porcelain");
	const opts = {
		root,
		cfg: { ...cfg, build: ["node", "-e", "process.exit(4)"] },
		c: {
			version: 1,
			browser: "1.2",
			start: "/",
			steps: [],
			fixtures: [],
			check: { kind: "url", path: "/" },
		} as Case,
		id: "broken",
		good: "HEAD~1",
		bad: "HEAD",
		signal: new AbortController().signal,
		progress: () => {},
		trust: false,
	};
	await expect(hunt(opts)).rejects.toThrow("No sandbox");
	const interrupt = new AbortController();
	await expect(
		hunt({
			...opts,
			id: "interrupted",
			trust: true,
			signal: interrupt.signal,
			progress: () => interrupt.abort(),
		}),
	).rejects.toThrow();
	expect(
		JSON.parse(
			readFileSync(join(root, ".bugorigin/runs/interrupted.json"), "utf8"),
		).phase,
	).toBe("Interrupted");
	const result = await hunt({ ...opts, trust: true });
	expect(result.phase).toBe("Inconclusive");
	expect(result.rows.map((x) => x.reason)).toEqual([
		"Build failed or timed out",
		"Build failed or timed out",
	]);
	const abort = new AbortController();
	const sha = git(root, "rev-parse", "HEAD");
	await expect(
		worktree(root, sha, (dir) =>
			serve(dir, cfg, abort.signal, async () => {
				abort.abort();
				abort.signal.throwIfAborted();
			}),
		),
	).rejects.toThrow();
	expect(
		git(root, "worktree", "list", "--porcelain").match(/^worktree /gm),
	).toHaveLength(1);
	expect(readFileSync(f, "utf8")).toBe("dirty");
	expect(
		git(root, "status", "--porcelain").replace("?? .bugorigin/", "").trim(),
	).toBe(before);
	expect(readdirSync(root)).toContain("tracked");
	await serve(root, cfg, new AbortController().signal, async () =>
		expect((await fetch(cfg.url)).ok).toBe(true),
	);
}, 30000);
