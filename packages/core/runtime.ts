import { createHash } from "node:crypto";
import type { Page } from "playwright";
import type { Case, Settings, Trial } from "./model";

export function locate(page: Page, target: string) {
	if (target.startsWith("testid=")) return page.getByTestId(target.slice(7));
	if (target.startsWith("role=")) {
		const i = target.indexOf("|");
		return page.getByRole(
			target.slice(5, i) as Parameters<Page["getByRole"]>[0],
			{ name: target.slice(i + 1), exact: true },
		);
	}
	return page.locator(target.slice(4));
}
export async function picture(page: Page, mask: string[], target?: string) {
	const subject = target ? locate(page, target) : page;
	return subject.screenshot({
		animations: "disabled",
		maskColor: "#dce4df",
		caret: "hide",
		timeout: 3000,
		mask: [
			page.locator("input,textarea,[contenteditable],[data-private]"),
			...mask.map((s) => page.locator(s)),
		],
	});
}
export async function exercise(
	page: Page,
	url: string,
	c: Case,
	cfg: Pick<Settings, "settle" | "capture" | "mask">,
): Promise<Trial> {
	const begin = Date.now(),
		timeline: number[] = [];
	const digest = (data: string | Buffer) =>
		createHash("sha256").update(data).digest("hex");
	const check = c.check;
	let errors = 0,
		status: number | undefined,
		failed = false,
		phase = "Page unavailable";
	page.setDefaultTimeout(2200);
	page.on("pageerror", () => errors++);
	page.on("response", (response) => {
		const u = new URL(response.url());
		if (
			u.origin === url &&
			check.kind === "status" &&
			u.pathname === check.path
		)
			status = response.status();
		if (response.request().isNavigationRequest() && response.status() >= 400)
			failed = true;
	});
	await page.context().route("**/*", async (r) => {
		const u = new URL(r.request().url());
		if (u.origin !== url) return r.abort();
		const fixture = c.fixtures.find((f) => f.path === u.pathname);
		if (fixture)
			return r.fulfill({
				status: fixture.status,
				contentType: "application/json",
				body: fixture.body,
			});
		await r.continue();
	});
	try {
		const response = await page.goto(url + c.start, { timeout: 10000 });
		if (!response?.ok()) throw Error();
		phase = "Counter is not numeric";
		const count = async () => {
			if (check.kind !== "counter") return 0;
			const raw = (await locate(page, check.target).innerText()).trim();
			if (!/^-?\d+$/.test(raw)) throw Error();
			return Number(raw);
		};
		const initial = await count();
		for (const [i, s] of c.steps.entries()) {
			phase = "Step " + (i + 1) + " unavailable or timed out";
			if (s.action === "goto") await page.goto(url + s.path);
			else if (s.action === "scroll")
				await page.evaluate(([x, y]) => window.scrollTo(x, y), [s.x, s.y]);
			else if (s.action === "click") await locate(page, s.target).click();
			else if (s.action === "fill") await locate(page, s.target).fill(s.value);
			else await locate(page, s.target).press(s.key);
			timeline.push(Date.now() - begin);
		}
		phase = "Missing or ambiguous assertion target, response or page";
		async function sample() {
			if (failed || new URL(page.url()).origin !== url) throw Error();
			switch (check.kind) {
				case "url":
					return [new URL(page.url()).pathname, check.path];
				case "status":
					if (status === undefined) throw Error();
					return [status, check.status];
				case "counter":
					return [(await count()) - initial, check.delta];
				case "hidden":
				case "visible": {
					if (!(await locate(page, check.anchor).isVisible())) throw Error();
					const el = locate(page, check.target);
					if ((await el.count()) > 1) throw Error();
					return [await el.isVisible(), check.kind === "visible"];
				}
				case "visual":
					return [
						digest(await picture(page, cfg.mask, check.target)),
						check.sha256,
					];
				case "text": {
					const el = locate(page, check.target);
					if (!(await el.isVisible())) throw Error();
					return [(await el.innerText()).trim(), check.expected];
				}
			}
		}
		await page.waitForTimeout(cfg.settle);
		const [actual, expected] = await sample();
		await page.waitForTimeout(Math.min(cfg.settle, 300));
		if ((await sample())[0] !== actual)
			return {
				state: "INCONCLUSIVE",
				reason: "Observation changed during sampling",
				ms: Date.now() - begin,
				timeline,
				errors,
			};
		phase = "Screenshot failed";
		const frame = cfg.capture
			? "data:image/png;base64," +
				(await picture(page, cfg.mask)).toString("base64")
			: undefined;
		return {
			state: actual === expected ? "GOOD" : "BAD",
			signature: digest(JSON.stringify([check, actual])),
			ms: Date.now() - begin,
			errors,
			frame,
			timeline,
		};
	} catch {
		return {
			state: "SKIP",
			reason: phase,
			ms: Date.now() - begin,
			timeline,
			errors,
		};
	}
}
