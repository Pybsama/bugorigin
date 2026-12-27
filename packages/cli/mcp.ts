import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import {
	caseFile,
	Config,
	Scenario,
	local,
	read,
	save,
	validate,
	type Report,
} from "../core/model";
import { serve } from "../git/process";
import { hunt } from "../git/hunt";
import { replay } from "../recorder";
import { spec } from "../reporter";

function answer(data: unknown) {
	return { content: [{ type: "text" as const, text: JSON.stringify(data) }] };
}
function summary(r: Report) {
	return {
		phase: r.phase,
		found: r.found,
		parent: r.parent,
		candidates: r.candidates,
		original: r.original,
		steps: r.scenario.steps.length,
		history: r.history,
		rows: r.rows.map((x) => ({
			sha: x.sha,
			state: x.state,
			attempts: x.trials.length,
		})),
	};
}
export async function mcp(root: string, trust: boolean) {
	const server = new McpServer({ name: "bugorigin", version: "0.1.0" });
	const name = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/);
	const cfg = () => Config.parse(read(local(root, "bugorigin.json")));
	const get = (id: string) => Scenario.parse(read(caseFile(root, id)));
	let busy = false;
	async function guarded(fn: () => Promise<unknown>) {
		if (!trust)
			return answer({ error: "Host authorization required at server startup" });
		if (busy) return answer({ error: "Busy" });
		busy = true;
		try {
			return answer(await fn());
		} catch {
			return answer({
				error: "Local operation failed. Inspect the project locally.",
			});
		} finally {
			busy = false;
		}
	}
	server.registerTool(
		"import_case",
		{
			description: "Import a new synthetic scenario from JSON",
			inputSchema: { name, json: z.string().max(100000) },
		},
		({ name, json }) =>
			guarded(async () => {
				const file = caseFile(root, name);
				if (existsSync(file)) throw Error();
				const c = Scenario.parse(JSON.parse(json));
				validate(c, cfg());
				save(file, c);
				return { name, steps: c.steps.length };
			}),
	);
	for (const key of ["replay", "verify_fix"]) {
		server.registerTool(
			key,
			{
				description: "Check the local checkout in repeated fresh contexts",
				inputSchema: { name },
			},
			({ name }, { signal }) =>
				guarded(async () => {
					const c = get(name),
						settings = cfg(),
						browser = await chromium.launch();
					try {
						const result = await serve(root, settings, signal, () =>
							replay(browser, c, settings, signal),
						);
						return {
							state: result.state,
							attempts: result.trials.length,
							passed: result.state === "GOOD",
						};
					} finally {
						await browser.close();
					}
				}),
		);
	}
	const ref = z.string().regex(/^[a-f0-9]{7,64}$/);
	server.registerTool(
		"hunt",
		{
			description: "Bisect reviewed commits with a local case",
			inputSchema: { name, good: ref, bad: ref },
		},
		({ name, good, bad }, { signal }) =>
			guarded(async () => {
				const r = await hunt({
					root,
					cfg: cfg(),
					c: get(name),
					id: name,
					good,
					bad,
					trust,
					signal: AbortSignal.any([signal, AbortSignal.timeout(1800000)]),
					progress: () => {},
				});
				if (r.found) save(caseFile(root, name + "-min"), r.scenario);
				return summary(r);
			}),
	);
	server.registerTool(
		"get_report",
		{
			description: "Read verdicts without raw scenario data, patches or frames",
			inputSchema: { name },
		},
		async ({ name }) => {
			try {
				return answer(
					summary(read(local(root, ".bugorigin/runs/" + name + ".json"))),
				);
			} catch {
				return answer({ error: "Report unavailable" });
			}
		},
	);
	server.registerTool(
		"export_test",
		{
			description: "Write a local spec and return its relative path",
			inputSchema: { name },
		},
		({ name }) =>
			guarded(async () => {
				const c = get(name),
					settings = cfg();
				validate(c, settings);
				const path = ".bugorigin/" + name + ".spec.mjs";
				save(local(root, path), spec(c, settings));
				return { path };
			}),
	);
	await server.connect(new StdioServerTransport());
}
