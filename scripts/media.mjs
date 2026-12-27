import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
const dir = resolve(process.argv[2] || ".bugorigin/capture");
const dest = resolve("docs/media");
mkdirSync(dest, { recursive: true });
const shots = JSON.parse(readFileSync(join(dir, "shots.json")));
const r = JSON.parse(readFileSync(".bugorigin/runs/demo.json"));
const img = (name) =>
	"data:image/png;base64," +
	readFileSync(join(dir, name + ".png")).toString("base64");
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 640 } });
const style =
	"<style>*{box-sizing:border-box}body{margin:0;background:#101216;color:#f6f7fa;font:24px Segoe UI,Arial}b{color:#71dfb7}small{font:600 19px Consolas,monospace;letter-spacing:2px;color:#75dfbb}h1{font-size:64px;letter-spacing:-2.5px;line-height:1.08;margin:24px 0}span{color:#ff938a}img{display:block;width:100%;border-radius:14px}p{color:#b4bdcb;line-height:1.5}section{display:flex;align-items:center;gap:46px;padding:64px;height:100vh}article{width:505px;flex-shrink:0}figure{margin:0;flex:1}figcaption{display:flex;justify-content:space-between;font:20px Consolas;margin-bottom:12px}</style>";
await p.setContent(
	style +
		'<section><article><small>↳ &nbsp; BUGORIGIN &nbsp; / &nbsp; MIT</small><h1>Record the bug.<br>Find the commit.<br><b>Prove the fix.</b></h1><p>Local Git bisection for browser bugs.<br>One replay becomes a regression test.</p></article><figure><figcaption><b>GOOD &nbsp; $96</b><span>BAD &nbsp; $144</span></figcaption><img src="' +
		img("overview") +
		'"></figure></section>',
);
await p.screenshot({ path: join(dest, "social.png") });
await p.setViewportSize({ width: 720, height: 1280 });
const mobile = await browser.newPage({ viewport: { width: 640, height: 940 } });
await mobile.goto(pathToFileURL(".bugorigin/demo.html").href);
const portrait = [];
async function card(title, caption, src, seconds) {
	const name = "short" + portrait.length;
	await p.setContent(
		style +
			"<style>body{padding:42px 32px}h1{font-size:39px;margin:12px 0 25px;letter-spacing:-1px}img{height:930px;object-fit:contain;background:#15171c}p{margin-top:24px;font-size:26px}</style><small>BUGORIGIN &nbsp; / &nbsp; " +
			String(portrait.length + 1).padStart(2, "0") +
			"</small><h1>" +
			title +
			'</h1><img src="' +
			src +
			'"><p>' +
			caption +
			"</p>",
	);
	await p.screenshot({ path: join(dir, name + ".png") });
	portrait.push([name, seconds]);
}
const shot = async (selector) =>
	"data:image/png;base64," +
	(await mobile.locator(selector).screenshot()).toString("base64");
await card(
	"A coupon that <span>adds</span> $24",
	"SAVE20 should take a $120 order down to $96. This checkout charges $144.",
	await shot(".split"),
	3.5,
);
await card(
	"Record the checkout",
	"The recorder captured six actions. Only three are needed to reproduce the bug.",
	await shot(".lower section:first-child"),
	2.7,
);
for (const [i, t] of [
	[4, 1.3],
	[15, 1],
	[25, 1],
	[33, 1.8],
]) {
	await card(
		"Run <b>bugorigin demo</b>",
		"Actual CLI output · accelerated<br>Each candidate runs in a fresh checkout.",
		img("run" + String(i).padStart(3, "0")),
		t,
	);
}
await card(
	"The first bad revision",
	"Chromium reproduced the mismatch twice at <b>" +
		r.found.slice(0, 8) +
		"</b>. Its parent passed twice.",
	img("phone"),
	3.5,
);
await card(
	"Check the patch",
	"The checkout added the discount. The patch suggests a cause that we can test.",
	await shot(".lower"),
	3.5,
);
await card(
	"One test. Two outcomes.",
	"The same Playwright spec <span>failed before</span> and <b>passed after</b> the repair.",
	img("run036"),
	3,
);
await card(
	"BugOrigin &nbsp; <b>·</b> &nbsp; MIT",
	"Record the bug. Find the commit. Prove the fix.<br>Local Git + Playwright.",
	img("phone"),
	3,
);
await browser.close();
function encode(items, file, filter, options) {
	const input =
		items
			.map(
				([name, length]) =>
					"file '" + name + ".png'\nduration " + length + "\n",
			)
			.join("") +
		"file '" +
		items.at(-1)[0] +
		".png'\n";
	writeFileSync(join(dir, "frames.txt"), input);
	execFileSync(
		"ffmpeg",
		[
			"-hide_banner",
			"-loglevel",
			"error",
			"-y",
			"-f",
			"concat",
			"-safe",
			"1",
			"-i",
			"frames.txt",
			"-vf",
			filter,
			...options,
			join(dest, file),
		],
		{ cwd: dir },
	);
}
const video = [
	"-c:v",
	"libx264",
	"-preset",
	"veryfast",
	"-crf",
	"17",
	"-pix_fmt",
	"yuv420p",
	"-movflags",
	"+faststart",
];
const wide = shots.filter(([name]) => !name.startsWith("phone"));
encode(wide, "demo.mp4", "fps=20", video);
encode(portrait, "vertical.mp4", "fps=20", video);
encode(
	wide,
	"demo.gif",
	"fps=5,scale=960:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=bayer",
	["-loop", "0"],
);
for (const name of ["overview", "patch", "light"])
	copyFileSync(join(dir, name + ".png"), join(dest, name + ".png"));
