import { chromium } from "playwright";
import { existsSync, realpathSync } from "node:fs";
import { platform, arch, release } from "node:os";
import { git, worktree, serve, resolveRef } from "./process";
import {
	save,
	read,
	local,
	hash,
	secret,
	validate,
	type Case,
	type Settings,
	type Report,
	type Result,
} from "../core/model";
import { minimize } from "../core/reduce";
import { replay } from "../recorder";

export function cleanPatch(diff: string) {
	return diff
		.split("\n")
		.slice(0, 600)
		.map((line) =>
			secret.test(line) ||
			/https?:\/\/|[A-Z]:[\\/]|\/Users\/|\/home\/|[?&]\w+=/i.test(line)
				? line[0] + " [redacted]"
				: line.slice(0, 300),
		)
		.join("\n");
}
type Options = {
	root: string;
	cfg: Settings;
	c: Case;
	good: string;
	bad: string;
	id: string;
	signal: AbortSignal;
	progress: (s: string) => void;
	onlyMin?: boolean;
	noMin?: boolean;
	trust: boolean;
	resume?: boolean;
	recording?: Report["recording"];
};
export async function hunt(o: Options) {
	if (!o.trust)
		throw Error(
			"No sandbox available. Review every revision and use --trust only for trusted projects.",
		);
	const { root, cfg, signal, progress } = o;
	validate(o.c, cfg);
	const good = resolveRef(root, o.good),
		bad = resolveRef(root, o.bad);
	if (good === bad || git(root, "merge-base", good, bad) !== good)
		throw Error("GOOD must be a strict ancestor of BAD");
	const { settle, timeout, capture, attempts, mask } = cfg;
	const report: Report = {
		id: o.id,
		created: new Date().toISOString(),
		settings: { settle, timeout, capture, attempts, mask },
		good,
		bad,
		scenario: o.c,
		original: o.c.steps.length,
		history: [],
		rows: [],
		note: "",
		candidates: [],
		phase: "Preflight",
		order: [
			good,
			...git(root, "rev-list", "--reverse", good + ".." + bad).split("\n"),
		],
		recording: o.recording,
	};
	const out = local(root, ".bugorigin/runs/" + o.id + ".json");
	const persist = () => save(out, report);
	const browser = await chromium.launch();
	const environment = [
		realpathSync(root),
		cfg,
		browser.version(),
		process.version,
		platform(),
		arch(),
		release(),
		"0.1.0",
	];
	async function probe(sha: string, c: Case, fresh = false) {
		signal.throwIfAborted();
		const cache = local(
			root,
			".bugorigin/cache/" + hash([sha, c, environment]) + ".json",
		);
		let r: Result;
		if (!fresh && o.resume && existsSync(cache))
			r = { ...read(cache), cached: true };
		else {
			try {
				r = await worktree(root, sha, (dir) =>
					serve(dir, cfg, signal, () => replay(browser, c, cfg, signal)),
				);
				r.sha = sha;
			} catch (e) {
				signal.throwIfAborted();
				const msg = e instanceof Error ? e.message : "";
				r = {
					sha,
					trials: [],
					state: "SKIP",
					reason:
						/^(Build failed|Server failed|Port already|Server exited|Chromium version)/.test(
							msg,
						)
							? msg
							: "Checkout or browser infrastructure failed",
				};
			}
			if (r.state === "GOOD" || r.state === "BAD") save(cache, r);
		}
		progress(
			report.phase +
				"  " +
				sha.slice(0, 8) +
				"  " +
				r.state +
				"  " +
				c.steps.length +
				" steps" +
				(r.reason ? "  " + r.reason : ""),
		);
		if (report.phase !== "Minimize") {
			report.rows.push(r);
			persist();
		}
		return r;
	}
	function finish(note: string, phase = "Inconclusive") {
		report.note = note;
		report.phase = phase;
		persist();
		return report;
	}
	try {
		const g = await probe(good, o.c, true),
			b = await probe(bad, o.c, true);
		if (g.state !== "GOOD" || b.state !== "BAD" || !b.signature)
			return finish(
				"Endpoint checks did not establish the requested regression.",
			);
		const sig = b.signature;
		if (!o.noMin) {
			report.phase = "Minimize";
			report.scenario = await minimize(
				o.c,
				sig,
				(test, which) => probe(which === "good" ? good : bad, test),
				report.history,
			);
			persist();
		}
		const c = report.scenario;
		report.phase = "Validate";
		const ga = await probe(good, c, true),
			ba = await probe(bad, c, true);
		if (ga.state !== "GOOD" || ba.state !== "BAD" || ba.signature !== sig)
			return finish("Reduced case failed validation.");
		if (o.onlyMin) return finish("Verified on both revisions.", "Minimized");
		report.phase = "Bisect";
		let upper = bad;
		const lower = [good],
			seen = new Set<string>();
		const range = () =>
			git(root, "rev-list", upper, "--not", ...lower)
				.split("\n")
				.filter(Boolean);
		await worktree(root, bad, async (dir) => {
			try {
				git(dir, "bisect", "start", "--no-checkout", bad, good);
				while (range().length > 1) {
					signal.throwIfAborted();
					const sha = git(dir, "rev-parse", "--verify", "BISECT_HEAD");
					if (seen.has(sha) || !range().includes(sha)) break;
					seen.add(sha);
					const r = await probe(sha, c);
					if (r.state === "BAD" && r.signature !== sig) {
						r.state = "INCONCLUSIVE";
						r.reason = "Different failure signature";
					}
					if (r.state === "BAD") upper = sha;
					if (r.state === "GOOD") lower.push(sha);
					try {
						git(
							dir,
							"bisect",
							r.state === "BAD" ? "bad" : r.state === "GOOD" ? "good" : "skip",
							sha,
						);
					} catch {
						break;
					} // Git returns non-zero for a skip-only interval.
				}
			} finally {
				git(dir, "bisect", "reset");
			}
		});
		report.candidates = range();
		if (
			report.candidates.length !== 1 ||
			git(root, "rev-list", "--merges", good + ".." + bad)
		)
			return finish(
				"Skipped revisions or merges limit attribution. Inspect the remaining range.",
			);
		const found = report.candidates[0],
			parent = git(root, "rev-parse", found + "^");
		report.phase = "Confirm";
		const p = await probe(parent, c, true),
			f = await probe(found, c, true);
		if (p.state !== "GOOD" || f.state !== "BAD" || f.signature !== sig)
			return finish("The boundary did not reproduce on fresh attempts.");
		report.found = found;
		report.parent = parent;
		if (cfg.patch)
			report.diff = cleanPatch(
				git(
					root,
					"diff",
					"--no-ext-diff",
					"--no-textconv",
					"--unified=3",
					parent,
					found,
					"--",
				),
			);
		return finish(
			"Parent passed and the first bad revision reproduced the same mismatch. The patch is evidence, not line-level attribution.",
			"Confirmed",
		);
	} catch (e) {
		finish(
			signal.aborted
				? "Cancelled. Resume with --resume."
				: "Investigation interrupted.",
			"Interrupted",
		);
		throw e;
	} finally {
		await browser.close();
	}
}
