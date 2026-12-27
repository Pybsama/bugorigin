import { z } from "zod";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { resolve, dirname, join } from "node:path";

export const secret =
	/password|authorization|set-cookie|cookie:|bearer\s|api[_-]?key|token|secret|private.key|gh[pousr]_|github_pat_|AKIA[A-Z0-9]|[\w.+-]+@[\w.-]+\.|[A-Za-z0-9_-]{32,}/i;
export const safe = (s: string) => !secret.test(s) && !/[^\S ]|\p{Cc}/u.test(s);
const literal = z.string().max(180).refine(safe);
export const route = z
	.string()
	.regex(/^\/(?!\/)[a-zA-Z0-9_./-]*$/)
	.max(200)
	.refine((s) => safe(s) && !s.includes(".."));
const target = literal.refine((s) =>
	/^(testid=.+|css=.+|role=\w+\|.+)$/.test(s),
);
const step = z.discriminatedUnion("action", [
	z.strictObject({ action: z.literal("goto"), path: route }),
	z.strictObject({ action: z.literal("click"), target }),
	z.strictObject({ action: z.literal("fill"), target, value: literal }),
	z.strictObject({
		action: z.literal("press"),
		target,
		key: z.enum([
			"Enter",
			"Escape",
			"Tab",
			"ArrowDown",
			"ArrowUp",
			"ArrowLeft",
			"ArrowRight",
			"Space",
		]),
	}),
	z.strictObject({
		action: z.literal("scroll"),
		x: z.number().int(),
		y: z.number().int(),
	}),
]);
export const Check = z.discriminatedUnion("kind", [
	z.strictObject({ kind: z.literal("text"), target, expected: literal }),
	z.strictObject({ kind: z.literal("visible"), target, anchor: target }),
	z.strictObject({ kind: z.literal("hidden"), target, anchor: target }),
	z.strictObject({
		kind: z.literal("counter"),
		target,
		delta: z.number().int(),
	}),
	z.strictObject({ kind: z.literal("url"), path: route }),
	z.strictObject({
		kind: z.literal("status"),
		path: route,
		status: z.number().int().min(100).max(599),
	}),
	z.strictObject({
		kind: z.literal("visual"),
		target,
		sha256: z.string().regex(/^[a-f0-9]{64}$/),
	}),
]);
export const env = {
	viewport: { width: 1280, height: 800 },
	locale: "en-US",
	timezoneId: "UTC",
	reducedMotion: "reduce",
	serviceWorkers: "block",
} as const;
export const Scenario = z.strictObject({
	version: z.literal(1),
	browser: z.string().regex(/^\d+(\.\d+){1,3}$/),
	start: route,
	steps: z.array(step).max(500),
	check: Check,
	fixtures: z
		.array(
			z.strictObject({
				path: route,
				status: z.number().int().min(200).max(599),
				body: literal,
			}),
		)
		.max(30)
		.default([]),
});
const command = z.array(z.string().min(1).max(256).refine(safe)).min(1).max(40);
export const Config = z.strictObject({
	url: z
		.string()
		.regex(/^http:\/\/(127\.0\.0\.1|localhost):[0-9]{2,5}$/)
		.refine((s) => URL.canParse(s)),
	start: command,
	build: command.optional(),
	timeout: z.number().int().min(1000).max(600000).default(30000),
	attempts: z.number().int().min(2).max(6).default(2),
	settle: z.number().int().min(100).max(10000).default(450),
	values: z.array(literal).default([]),
	capture: z.boolean().default(false),
	mask: z.array(literal).default([]),
	patch: z.boolean().default(false),
});
export type Case = z.infer<typeof Scenario>;
export type Step = Case["steps"][number];
export type Settings = z.infer<typeof Config>;
export type Verdict = "GOOD" | "BAD" | "SKIP" | "INCONCLUSIVE";
export type Trial = {
	state: Verdict;
	signature?: string;
	reason?: string;
	ms: number;
	errors?: number;
	frame?: string;
	timeline?: number[];
};
export type Result = {
	sha: string;
	state: Verdict;
	reason?: string;
	signature?: string;
	trials: Trial[];
	cached?: boolean;
};
export type Reduction = {
	from: number;
	to: number;
	offset: number;
	accepted: boolean;
	good: Verdict;
	bad: Verdict;
};
export type Report = {
	id: string;
	created: string;
	scenario: Case;
	original: number;
	history: Reduction[];
	rows: Result[];
	order?: string[];
	proof?: { before: string; after: string; fixed: string };
	good: string;
	bad: string;
	found?: string;
	parent?: string;
	candidates: string[];
	note: string;
	diff?: string;
	phase: string;
	settings: Pick<
		Settings,
		"attempts" | "settle" | "capture" | "timeout" | "mask"
	>;
	recording?: { errors: number; paths: string[]; frames: string[] };
};
export const hash = (obj: unknown) =>
	createHash("sha256").update(JSON.stringify(obj)).digest("hex");
export function read(file: string) {
	return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}
export function save(file: string, obj: unknown) {
	fs.mkdirSync(dirname(file), { recursive: true });
	const tmp = file + "." + process.pid + ".tmp";
	fs.writeFileSync(
		tmp,
		typeof obj === "string" ? obj : JSON.stringify(obj, null, 2) + "\n",
		{ flag: "wx", mode: 0o600 },
	);
	fs.renameSync(tmp, file);
}
export function local(root: string, relative: string) {
	if (
		!/^[a-z0-9_.-]+(\/[a-z0-9_.-]+)*$/i.test(relative) ||
		relative
			.split("/")
			.some(
				(s) =>
					s === "." ||
					s === ".." ||
					s.endsWith(".") ||
					/^(con|nul|prn|aux|com\d|lpt\d)(\.|$)/i.test(s),
			)
	)
		throw Error("Use a safe relative path");
	let f = resolve(root);
	for (const segment of relative.split("/")) {
		f = join(f, segment);
		if (fs.lstatSync(f, { throwIfNoEntry: false })?.isSymbolicLink())
			throw Error("Symlink outside storage policy");
	}
	return f;
}
export function caseFile(root: string, name: string) {
	return local(root, ".bugorigin/cases/" + identifier(name) + ".json");
}
export function identifier(s: string) {
	if (!/^[a-z0-9][a-z0-9_-]{0,80}$/i.test(s)) throw Error("Invalid name");
	return s;
}
export function validate(c: Case, config: Settings) {
	for (const step of c.steps)
		if (step.action === "fill" && !config.values.includes(step.value))
			throw Error("Input is not in the synthetic values allowlist");
}
