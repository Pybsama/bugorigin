import { describe, it, expect } from "vitest";
import { classify, minimize } from "../packages/core/reduce";
import {
	local,
	Scenario,
	Config,
	validate,
	route,
	type Case,
	type Result,
} from "../packages/core/model";
import { resolveRef } from "../packages/git/process";
import { cleanPatch } from "../packages/git/hunt";
const sample: Case = {
	version: 1,
	browser: "1.2",
	start: "/",
	steps: [
		{ action: "click", target: "testid=first" },
		{ action: "click", target: "testid=second" },
	],
	fixtures: [],
	check: { kind: "text", target: "css=#value", expected: "yes" },
};
describe("Evidence rules", () => {
	it("requires a common mismatch", () => {
		expect(
			classify("x", [
				{ state: "BAD", ms: 1, signature: "a" },
				{ state: "BAD", ms: 2, signature: "b" },
			]).state,
		).toBe("INCONCLUSIVE");
		expect(
			classify("x", [
				{ state: "BAD", ms: 1 },
				{ state: "GOOD", ms: 1 },
			]).state,
		).toBe("INCONCLUSIVE");
	});
	it("keeps the only difference that passes on GOOD", async () => {
		const reduced = await minimize(
			sample,
			"same",
			async (c, which): Promise<Result> => ({
				state:
					which === "good" && c.steps.includes(sample.steps[1])
						? "GOOD"
						: "BAD",
				signature: c.steps.length ? "same" : "other",
				sha: which,
				trials: [],
			}),
		);
		expect(reduced.steps).toEqual([sample.steps[1]]);
	});
	it("does not drop steps for a different error", async () => {
		expect(
			(
				await minimize(sample, "wrong", async (_, which) => ({
					state: which === "good" ? "GOOD" : "BAD",
					signature: "other",
					sha: which,
					trials: [],
				}))
			).steps,
		).toHaveLength(2);
	});
});
describe("Storage boundaries", () => {
	it.each([
		"../x",
		"x/../y",
		"C:\\temp",
		"NUL",
		"foo:ads",
		"/path",
		"CON.json",
		"--bad/../../x",
	])("blocks %s", (path) => expect(() => local(".", path)).toThrow());
	it.each(["--help", "a b", "abc;exit", "HEAD..main"])(
		"rejects revision %s",
		(s) => expect(() => resolveRef(".", s)).toThrow("Unsafe"),
	);
	it.each(["//other", "/cart?token=abc", "/secret", "/../admin"])(
		"rejects unsafe path %s",
		(path) => expect(route.safeParse(path).success).toBe(false),
	);
	it("excludes common secrets and arbitrary inputs", () => {
		expect(Scenario.safeParse({ ...sample, cookies: [] }).success).toBe(false);
		expect(
			Scenario.safeParse({
				...sample,
				check: { ...sample.check, expected: "Bearer abc" },
			}).success,
		).toBe(false);
		expect(
			cleanPatch(
				'@@ -1 +1 @@\n+const token = "sensitive"\n-Authorization: Bearer abc',
			),
		).not.toMatch(/sensitive|abc/);
		expect(() =>
			validate(
				{
					...sample,
					steps: [
						{ action: "fill", target: "testid=value", value: "unreviewed" },
					],
				},
				Config.parse({ url: "http://localhost:3000", start: ["node", "app"] }),
			),
		).toThrow();
	});
});
