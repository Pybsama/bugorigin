import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const dir = process.argv[2] || ".bugorigin/capture";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const shots = [];
async function shot(name, duration) {
	const path = dir + "/" + name + ".png";
	await page.screenshot({ path });
	shots.push([name, duration]);
}
try {
	if (!process.argv.includes("--report-only")) {
		await page.setContent(
			"<style>body{background:#101216;color:#e5e9f1;font:27px/1.7 Consolas,monospace;padding:62px}h3{color:#74e2bc}div{white-space:pre}</style><h3>$ node dist/cli.mjs demo</h3><div></div>",
		);
		const proc = spawn(process.execPath, ["dist/cli.mjs", "demo"], {
			stdio: ["ignore", "ignore", "pipe"],
		});
		const done = new Promise((resolve) => proc.once("close", resolve));
		const lines = [];
		for await (const line of createInterface({ input: proc.stderr })) {
			console.log(line);
			lines.push(line);
			await page.locator("div").evaluate((e, s) => {
				e.textContent = s;
			}, lines.slice(-15).join("\n"));
			await shot(
				"run" + String(lines.length).padStart(3, "0"),
				lines.length === 1 || line.startsWith("Confirmed") ? 1.3 : 0.22,
			);
		}
		if ((await done) !== 0) throw Error("Demo failed");
	}
	await page.goto(pathToFileURL(".bugorigin/demo.html").href);
	await page.locator(".graph").waitFor();
	await shot("overview", 3);
	await page.getByText("Overlay", { exact: true }).click();
	await page.locator(".stack").scrollIntoViewIfNeeded();
	await shot("overlay", 1.2);
	await page.getByText("Pixel diff", { exact: true }).click();
	await page.getByText(/changed pixels/).waitFor();
	await page.waitForTimeout(300);
	await shot("diff", 2);
	await page.getByText("Side by side", { exact: true }).click();
	await page
		.locator(".lower")
		.evaluate((e) => e.scrollIntoView({ block: "end" }));
	await shot("patch", 3);
	await page.getByText("Scenario editor", { exact: true }).click();
	await page.evaluate(() => scrollTo(0, 0));
	await shot("editor", 1.5);
	await page
		.locator(".nav")
		.getByText("Investigation", { exact: true })
		.click();
	await page.getByText("Export", { exact: true }).click();
	await shot("export", 1.8);
	await page.getByText("Export", { exact: true }).click();
	await page.getByText("Light theme", { exact: true }).click();
	await shot("light", 1.5);
	await page.setViewportSize({ width: 600, height: 1066 });
	await page.getByText("Dark theme", { exact: true }).click();
	await shot("phone", 1);
	await page
		.locator(".lower")
		.evaluate((e) => e.scrollIntoView({ block: "start" }));
	await shot("phone-patch", 1);
	writeFileSync(dir + "/shots.json", JSON.stringify(shots));
} finally {
	await browser.close();
}
