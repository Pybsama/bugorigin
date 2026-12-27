import type { Page } from "playwright";
import type { Step } from "../core/model";
import { Check } from "../core/model";

export async function editor(page: Page, steps: Step[]) {
	const browser = page.context().browser();
	if (!browser) throw Error("Missing recorder browser");
	const panel = await browser.newPage();
	const close = () => {
		void panel.close().catch(() => {});
	};
	page.once("close", close);
	try {
		await panel.setContent(`<!doctype html><title>BugOrigin Recorder</title>
 <style>
 body{background:#101216;color:#edf0f7;font:16px/1.5 system-ui;margin:60px auto;padding:0 24px;max-width:940px}
 main{display:grid;grid-template-columns:1fr 1fr;gap:22px}
 section{background:#191c22;border:1px solid #2b3038;border-radius:14px;padding:24px}
 h2{margin-top:0;font-size:19px}b{color:#74e2bc}p,label{color:#b4bdcb}
 label,input,select{display:block;width:100%;margin:12px 0}
 input,select,button{background:#101216;color:inherit;padding:12px;border:1px solid #38404c;border-radius:8px;font:inherit;box-sizing:border-box}
 button{background:#74e2bc;color:#0a3127;font-weight:600;cursor:pointer}
 li{font:14px/2 Consolas,monospace;overflow-wrap:anywhere}
 output{display:block;color:#ff887e;margin:12px 0}
 </style>
 <b>● &nbsp; BugOrigin / Recording</b><h1>What should happen?</h1>
 <p>Reproduce the bug in the app tab, then return here. Use synthetic values only.</p>
 <main><section><h2>Recorded actions</h2><ol></ol></section>
 <section><h2>Expected behavior</h2><form>
 <label>Check<select name="kind">
 <option value="text">Exact text</option><option value="visible">Element appears</option><option value="hidden">Element disappears</option>
 <option value="counter">Numeric change</option><option value="url">URL path</option><option value="status">HTTP response</option>
 <option value="baseline">Use current region as reference</option><option value="visual">Match a reference hash</option>
 </select></label><div></div><output></output><button>Save recording</button></form></section></main>`);
		const result = Promise.withResolvers<unknown>();
		panel.once("close", () => result.reject(Error("Recorder closed")));
		await panel.exposeFunction("actions", () =>
			steps.map(
				(s) =>
					s.action +
					"  " +
					("target" in s
						? s.target
						: s.action === "goto"
							? s.path
							: s.x + ", " + s.y),
			),
		);
		await panel.exposeFunction("saveCase", (obj: Record<string, string>) => {
			const raw = {
				...obj,
				...(obj.kind === "status"
					? { status: Number(obj.status) }
					: obj.kind === "counter"
						? { delta: Number(obj.delta) }
						: {}),
			};
			const check = Check.safeParse(
				obj.kind === "baseline"
					? { ...obj, kind: "visual", sha256: "0".repeat(64) }
					: raw,
			);
			if (!check.success)
				return (
					"Check " +
					check.error.issues.map((i) => i.path.join(".")).join(", ") +
					". Use safe synthetic values and explicit locators."
				);
			result.resolve(raw);
			return "";
		});
		await panel.evaluate(() => {
			const api = window as unknown as {
				actions: () => Promise<string[]>;
				saveCase: (o: Record<string, FormDataEntryValue>) => Promise<string>;
			};
			const form = document.forms[0],
				kind = form.querySelector("select") as HTMLSelectElement;
			const fields: Record<string, string[]> = {
				text: ["target", "expected"],
				visible: ["target", "anchor"],
				hidden: ["target", "anchor"],
				url: ["path"],
				counter: ["target", "delta"],
				status: ["path", "status"],
				visual: ["target", "sha256"],
				baseline: ["target"],
			};
			const labels: Record<string, string> = {
				target: "Locator",
				expected: "Expected text",
				anchor: "Stable visible anchor",
				path: "Path",
				status: "Expected HTTP status",
				delta: "Expected change",
				sha256: "Reference PNG SHA-256",
			};
			const update = () => {
				const group = form.querySelector("div") as HTMLDivElement;
				group.replaceChildren(
					...fields[kind.value].map((key) => {
						const label = document.createElement("label"),
							input = document.createElement("input");
						label.textContent = labels[key];
						input.name = key;
						input.required = key !== "expected";
						if (["target", "anchor"].includes(key))
							input.placeholder = "testid=total or css=#total";
						if (key === "path") input.placeholder = "/cart";
						label.append(input);
						return label;
					}),
				);
			};
			kind.onchange = update;
			update();
			form.onsubmit = async (e) => {
				e.preventDefault();
				const output = form.querySelector("output") as HTMLOutputElement;
				output.textContent = await api.saveCase(
					Object.fromEntries(new FormData(form)),
				);
			};
			setInterval(async () => {
				const items = await api.actions();
				document.querySelector("ol")?.replaceChildren(
					...items.map((s) => {
						const el = document.createElement("li");
						el.textContent = s;
						return el;
					}),
				);
			}, 350);
		});
		await page.bringToFront();
		return await result.promise;
	} finally {
		page.off("close", close);
		await panel.close().catch(() => {});
	}
}
