import { chromium, type Page, type Browser } from "playwright";
import { createHash } from "node:crypto";
import {
	Check,
	Scenario,
	env,
	route,
	validate,
	type Step,
	type Settings,
	type Case,
	type Trial,
	type Report,
} from "../core/model";
import { picture, exercise } from "../core/runtime";
import { classify } from "../core/reduce";

export async function replay(
	browser: Browser,
	c: Case,
	cfg: Settings,
	signal: AbortSignal,
) {
	validate(c, cfg);
	const trials: Trial[] = [];
	if (browser.version() !== c.browser) throw Error("Chromium version mismatch");
	for (let i = 0; i < cfg.attempts; i++) {
		signal.throwIfAborted();
		const context = await browser.newContext(env);
		const stop = () => {
			void context.close().catch(() => {});
		};
		signal.addEventListener("abort", stop, { once: true });
		try {
			const page = await context.newPage();
			const t = await exercise(page, cfg.url, c, {
				...cfg,
				capture: cfg.capture && i === 0,
			});
			trials.push(t);
		} finally {
			signal.removeEventListener("abort", stop);
			await context.close();
		}
	}
	signal.throwIfAborted();
	return classify("local", trials);
}

// Runs in an isolated, disposable browser. Only named synthetic values leave the page.
function install({ origin, values }: { origin: string; values: string[] }) {
	if (location.origin !== origin || window.top !== window) return;
	const send = (s: unknown) =>
		(window as unknown as { __bo: (s: unknown) => void }).__bo(s);
	const locator = (el: Element) => {
		const id = el.getAttribute("data-testid");
		if (id) return "testid=" + id;
		const name = el.getAttribute("aria-label") || el.textContent?.trim();
		const role =
			el.getAttribute("role") ||
			(el.tagName === "BUTTON" ? "button" : el.tagName === "A" ? "link" : "");
		if (role && name) return "role=" + role + "|" + name;
		if (el.id) return "css=#" + CSS.escape(el.id);
		const chain: string[] = [];
		for (
			let p: Element | null = el;
			p?.parentElement;
			p = p.parentElement
		) {
			const idx = Array.from(p.parentElement.children).indexOf(p) + 1;
			chain.unshift(p.tagName.toLowerCase() + ":nth-child(" + idx + ")");
			if (document.querySelectorAll(chain.join(">")).length === 1) break;
		}
		return "css=" + chain.join(">");
	};
	function watch(type: string, fn: (el: HTMLElement, e: Event) => void) {
		document.addEventListener(
			type,
			(e) => {
				const el = e.target;
				if (
					!(el instanceof HTMLElement) ||
					el.closest(
						"input[type=password],input[type=hidden],[autocomplete*=password],[autocomplete=one-time-code],[data-private],[contenteditable]",
					)
				)
					return;
				fn(el, e);
			},
			true,
		);
	}
	watch("click", (el) =>
		send({
			action: "click",
			target: locator(el.closest("button,a,[role=button],[data-testid]") || el),
		}),
	);
	watch("input", (el) => {
		if (
			(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) &&
			values.includes(el.value)
		)
			send({ action: "fill", target: locator(el), value: el.value });
	});
	watch("keydown", (el, e) => {
		const key = (e as KeyboardEvent).key;
		if (
			[
				"Enter",
				"Escape",
				"Tab",
				"ArrowDown",
				"ArrowUp",
				"ArrowLeft",
				"ArrowRight",
				" ",
			].includes(key) &&
			!(key === " " && el.matches("input,textarea"))
		)
			send({
				action: "press",
				target: locator(el),
				key: key === " " ? "Space" : key,
			});
	});
	let timer: number;
	window.addEventListener("scroll", () => {
		clearTimeout(timer);
		timer = window.setTimeout(
			() =>
				send({
					action: "scroll",
					x: Math.round(scrollX),
					y: Math.round(scrollY),
				}),
			120,
		);
	});
}
export async function record(
	cfg: Settings,
	signal: AbortSignal,
	finish: (page: Page, steps: Step[]) => Promise<unknown>,
	headless = false,
	start = "/",
) {
	const browser = await chromium.launch({ headless });
	const stop = () => {
		void browser.close();
	};
	signal.addEventListener("abort", stop, { once: true });
	try {
		const context = await browser.newContext(env),
			page = await context.newPage();
		const steps: Step[] = [];
		const recording: NonNullable<Report["recording"]> = {
			errors: 0,
			paths: [],
			frames: [],
		};
		const snap = async () => {
			if (cfg.capture && recording.frames.length < 20)
				recording.frames.push(
					"data:image/png;base64," +
						(await picture(page, cfg.mask)).toString("base64"),
				);
		};
		await context.route("**/*", (r) =>
			new URL(r.request().url()).origin === cfg.url ? r.continue() : r.abort(),
		);
		page.on("pageerror", () => recording.errors++);
		let lastGesture = 0;
		page.on("framenavigated", (frame) => {
			if (frame !== page.mainFrame()) return;
			const parsed = route.safeParse(new URL(frame.url()).pathname);
			if (parsed.success) {
				recording.paths.push(parsed.data);
				if (
					recording.paths.length > 1 &&
					Date.now() - lastGesture > 1200 &&
					steps.length < 500
				)
					steps.push({ action: "goto", path: parsed.data });
			}
		});
		await page.exposeBinding("__bo", ({ frame }, s) => {
			if (frame !== page.mainFrame() || steps.length >= 500) return;
			const parsed = Scenario.shape.steps.element.safeParse(s);
			if (!parsed.success) return;
			lastGesture = Date.now();
			const next = parsed.data,
				last = steps.at(-1);
			if (next.action === "fill" && !cfg.values.includes(next.value)) return;
			if (
				next.action === "fill" &&
				last?.action === "fill" &&
				last.target === next.target
			)
				steps.pop();
			steps.push(next);
		});
		await page.addInitScript(install, { origin: cfg.url, values: cfg.values });
		await page.goto(cfg.url + route.parse(start));
		await snap();
		const raw = await finish(page, steps);
		// Drain outstanding Playwright binding calls before snapshotting the final step.
		await page.evaluate(() =>
			(window as unknown as { __bo: (v: null) => Promise<void> }).__bo(null),
		);
		let check: Case["check"];
		if (
			typeof raw === "object" &&
			raw !== null &&
			"kind" in raw &&
			raw.kind === "baseline" &&
			"target" in raw &&
			typeof raw.target === "string"
		) {
			check = Check.parse({
				kind: "visual",
				target: raw.target,
				sha256: createHash("sha256")
					.update(await picture(page, cfg.mask, raw.target))
					.digest("hex"),
			});
		} else check = Check.parse(raw);
		await snap();
		return {
			scenario: Scenario.parse({
				version: 1,
				start,
				steps,
				check,
				browser: browser.version(),
			}),
			recording,
		};
	} finally {
		signal.removeEventListener("abort", stop);
		await browser.close();
	}
}
