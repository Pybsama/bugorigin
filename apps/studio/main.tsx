import { createRoot } from "react-dom/client";
import { useState, useRef, useEffect } from "react";
import {
	GitBranch,
	GitCommitHorizontal,
	Sun,
	Moon,
	Download,
	ChevronRight,
	LayoutGrid,
	CircleDot,
	SquarePen,
	Settings2,
	PanelTop,
	History,
	Check,
	Columns2,
	Layers,
	Scan,
	Terminal,
	ArrowRight,
	FileJson,
	Play,
	Copy,
} from "lucide-react";
import type { Report, Result, Step } from "../../packages/core/model";
import "./studio.css";
import { Projects } from "./projects";

const { report: r, test }: { report: Report; test: string } = JSON.parse(
	document.getElementById("data")?.textContent || "{}",
);
const source = "<!doctype html>" + document.documentElement.outerHTML;
const short = (sha?: string) => sha?.slice(0, 8) || "—";
const tabs = [
	"Projects",
	"Recorder",
	"Scenario editor",
	"Replay timeline",
	"Git history",
	"Investigation",
	"Settings",
];
const icons = [
	LayoutGrid,
	CircleDot,
	SquarePen,
	History,
	GitBranch,
	PanelTop,
	Settings2,
];
const results = new Map(r.rows.map((x) => [x.sha, x]));
const ordered = (r.order || Array.from(results.keys())).flatMap(
	(sha) => results.get(sha) || [],
);
const confirmed = r.found && results.get(r.found);
const describe = (s: Step) =>
	"target" in s
		? s.target +
			("value" in s ? " ← " + s.value : "key" in s ? " · " + s.key : "")
		: "path" in s
			? s.path
			: s.x + ", " + s.y;
function download(name: string, data: string) {
	const link = document.createElement("a");
	link.href = URL.createObjectURL(
		new Blob([data], { type: "application/octet-stream" }),
	);
	link.download = name;
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
function Patch() {
	let a = 0,
		b = 0;
	return (
		<section>
			<h3>
				<GitBranch size={16} />
				Revision patch
			</h3>
			<div className="code">
				{r.diff
					? r.diff.split("\n").map((line, i) => {
							const m = line.match(/^@@ -(\d+).*?\+(\d+)/);
							if (m) {
								a = +m[1];
								b = +m[2];
							}
							const type = line.startsWith("+")
								? "add"
								: line.startsWith("-")
									? "del"
									: "";
							const meta = !a || !!m || line.startsWith("diff --git");
							if (line.startsWith("diff --git")) a = b = 0;
							return (
								<div key={i} className={meta ? "meta" : type}>
									<i>{!meta && type !== "add" ? a++ : ""}</i>
									<i>{!meta && type !== "del" ? b++ : ""}</i>
									{line}
								</div>
							);
						})
					: "No patch captured. Enable patch on reviewed repositories."}
			</div>
			<p>{r.note}</p>
		</section>
	);
}
function Diff({ left, right }: { left: string; right: string }) {
	const ref = useRef<HTMLCanvasElement>(null);
	const [count, set] = useState(0);
	useEffect(() => {
		const canvas = ref.current;
		if (!canvas) return;
		const ctx = canvas.getContext("2d", { willReadFrequently: true });
		if (!ctx) return;
		const images = [left, right].map((src) => {
			const img = new Image();
			img.src = src;
			return img;
		});
		void Promise.all(images.map((i) => i.decode())).then(() => {
			const [a, b] = images;
			canvas.width = a.width;
			canvas.height = a.height;
			ctx.drawImage(a, 0, 0);
			const old = ctx.getImageData(0, 0, a.width, a.height).data;
			ctx.drawImage(b, 0, 0);
			const frame = ctx.getImageData(0, 0, a.width, a.height);
			const data = frame.data;
			let changed = 0;
			for (let i = 0; i < data.length; i += 4) {
				if (
					data[i] !== old[i] ||
					data[i + 1] !== old[i + 1] ||
					data[i + 2] !== old[i + 2]
				) {
					changed++;
					data[i] = 252;
					data[i + 1] = 42;
					data[i + 2] = 73;
				} else data[i + 3] = 65;
			}
			ctx.putImageData(frame, 0, 0);
			set(changed);
		});
	}, [left, right]);
	return (
		<div className="full">
			<canvas ref={ref} />
			<p>{count.toLocaleString()} changed pixels · exact RGB comparison</p>
		</div>
	);
}
function Compare({ left, right }: { left?: Result; right?: Result }) {
	const [mode, set] = useState(0),
		[opacity, fade] = useState(55);
	const x = left?.trials[0]?.frame,
		y = right?.trials[0]?.frame;
	return (
		<section>
			<div className="line">
				<h3>Browser evidence</h3>
				<div className="toggle">
					{["Side by side", "Overlay", "Pixel diff"].map((name, i) => {
						const Icon = [Columns2, Layers, Scan][i];
						return (
							<button
								type="button"
								key={name}
								onClick={() => set(i)}
								className={mode === i ? "on" : ""}
								disabled={!x || !y}
							>
								<Icon size={14} />
								{name}
							</button>
						);
					})}
				</div>
			</div>
			{x && y ? (
				mode === 0 ? (
					<div className="split">
						{[left, right].map((row, i) => (
							<div key={i} className="frame">
								<div className="label">
									<span className={row?.state}>● &nbsp;{row?.state}</span>{" "}
									{short(row?.sha)} <span className="end">1280 × 800</span>
								</div>
								<img
									src={i ? y : x}
									alt={i ? "Selected revision" : "Reference revision"}
								/>
							</div>
						))}
					</div>
				) : mode === 1 ? (
					<div className="full">
						<div className="stack">
							<img alt="Reference" src={x} />
							<img
								alt="Comparison"
								style={{ opacity: opacity / 100 }}
								src={y}
							/>
						</div>
						<label>
							Blend{" "}
							<input
								aria-label="Blend"
								type="range"
								value={opacity}
								onChange={(e) => fade(+e.target.value)}
							/>{" "}
							{opacity}%
						</label>
					</div>
				) : (
					<Diff left={x} right={y} />
				)
			) : (
				<p>Missing frames. Enable capture only for synthetic data.</p>
			)}
		</section>
	);
}
function Steps() {
	const c = r.scenario;
	return (
		<section>
			<h3>
				Reproduction{" "}
				<span className="end">
					{r.original} → {c.steps.length} steps
				</span>
			</h3>
			{c.steps.map((s, i) => (
				<div className="row" key={i}>
					<small>0{i + 1}</small>
					<strong>{s.action}</strong>
					<code>{describe(s)}</code>
				</div>
			))}
			<div className="assert">
				<Check size={16} />
				Expect {c.check.kind}{" "}
				<code>{Object.values(c.check).slice(1).join(" · ")}</code>
			</div>
		</section>
	);
}
function Logs() {
	return (
		<section>
			<h3>
				<Terminal size={16} />
				Run log<span className="end">Independent contexts</span>
			</h3>
			{r.rows.map((row, i) => (
				<div key={i} className="row">
					<code>{short(row.sha)}</code>
					<strong className={row.state}>{row.state}</strong>
					<small>
						{row.cached ? "cache " : ""}
						{row.reason || row.trials.map((t) => t.ms + " ms").join(" / ")}
					</small>
				</div>
			))}
		</section>
	);
}
function Editor() {
	const [steps, set] = useState(r.scenario.steps);
	const [check, edit] = useState(JSON.stringify(r.scenario.check, null, 2));
	let parsed: { kind?: string } | null;
	try {
		parsed = JSON.parse(check);
	} catch {
		parsed = null;
	}
	return (
		<>
			<section>
				<h3>Scenario draft</h3>
				{steps.map((s, i) => (
					<div className="row" key={i}>
						<code>
							{s.action} {describe(s)}
						</code>
						<button
							type="button"
							className="end"
							onClick={() => set(steps.filter((_, k) => k !== i))}
						>
							Remove
						</button>
					</div>
				))}
				<h3>Assertion JSON</h3>
				<textarea value={check} onChange={(e) => edit(e.target.value)} />
				<div className="line">
					<button
						type="button"
						onClick={() => {
							set(r.scenario.steps);
							edit(JSON.stringify(r.scenario.check, null, 2));
						}}
					>
						Reset
					</button>
					<button
						type="button"
						className="primary"
						disabled={!parsed?.kind}
						onClick={() =>
							download(
								"draft.json",
								JSON.stringify(
									{ ...r.scenario, steps, check: parsed },
									null,
									2,
								),
							)
						}
					>
						Download case
					</button>
				</div>
				<p>
					Save the draft under .bugorigin/cases and replay it to validate
					changes. This evidence stays unchanged.
				</p>
			</section>
			<section>
				<h3>Minimization history</h3>
				{r.history.map((h, i) => (
					<div key={i} className="row">
						<code>
							{h.from} → {h.to}
						</code>{" "}
						Offset {h.offset} · {h.good} / {h.bad}
						<strong className="end">{h.accepted ? "Kept" : "Rejected"}</strong>
					</div>
				))}
			</section>
		</>
	);
}
function App() {
	const [tab, go] = useState(5),
		[light, theme] = useState(false),
		[menu, toggle] = useState(false);
	const [selected, select] = useState(r.found || r.bad);
	const right = results.get(selected),
		left = results.get(r.parent || r.good);
	const exportItems = [
		["Report JSON", "report.json", JSON.stringify(r, null, 2)],
		["Standalone HTML", "report.html", source],
		["Playwright test", "regression.spec.mjs", test],
	];
	const graph = (
		<section className="graph">
			<div className="line">
				<h3>
					<GitCommitHorizontal size={18} />
					Checked revisions
				</h3>
				<small>
					{ordered.length} checked{" "}
					{r.order ? " / " + r.order.length + " commits" : ""}
				</small>
			</div>
			<div className="track">
				{ordered.map((row) => (
					<button
						type="button"
						key={row.sha}
						title={row.sha}
						onClick={() => select(row.sha)}
						className={row.state + (selected === row.sha ? " active" : "")}
					>
						<span />
						{short(row.sha).slice(0, 7)}
					</button>
				))}
			</div>
		</section>
	);
	return (
		<div className={light ? "light layout" : "layout"}>
			<aside>
				<div className="brand">
					<div className="logo">
						<GitBranch size={21} />
					</div>
					BugOrigin
				</div>
				<div className="project">
					<span>{r.id.slice(0, 1).toUpperCase()}</span>
					<div>
						{r.id}
						<small>Local workspace</small>
					</div>
				</div>
				{tabs.map((name, i) => {
					const Icon = icons[i];
					return (
						<div key={name}>
							{(i === 0 || i === 3) && (
								<div className="group">
									{i === 0 ? "Workspace" : "Analysis"}
								</div>
							)}
							<button
								type="button"
								onClick={() => go(i)}
								className={tab === i ? "nav on" : "nav"}
							>
								<Icon size={16} />
								{name}
							</button>
						</div>
					);
				})}
				<button
					type="button"
					className="nav bottom"
					onClick={() => theme(!light)}
				>
					{light ? <Moon size={16} /> : <Sun size={16} />}
					{light ? "Dark" : "Light"} theme
				</button>
				<small className="version">v0.1.0 &nbsp; · &nbsp; Offline report</small>
			</aside>
			<main>
				<header>
					<span>Workspace</span>
					<ChevronRight size={14} />
					{r.id}
					<ChevronRight size={14} />
					{tabs[tab]}
					<div className="end">
						<button
							type="button"
							className="primary"
							onClick={() => toggle(!menu)}
						>
							<Download size={15} />
							Export
						</button>
						{menu && (
							<div className="menu">
								{exportItems.map(([label, file, data]) => (
									<button
										type="button"
										key={label}
										onClick={() => {
											download(file, data);
											toggle(false);
										}}
									>
										<FileJson size={15} />
										{label}
									</button>
								))}
							</div>
						)}
					</div>
				</header>
				<article>
					{tab === 5 ? (
						<>
							<div className="line title">
								<div>
									<div className="eyebrow">
										<span /> {r.phase} regression
									</div>
									<h1>
										{confirmed ? "First bad commit" : "Investigation"}{" "}
										<code>{short(r.found)}</code>
									</h1>
								</div>
								<div className="stats">
									<div>
										<b>
											{r.original} → {r.scenario.steps.length}
										</b>
										Actions
									</div>
									<div>
										<b>
											{confirmed
												? confirmed.trials.filter((t) => t.state === "BAD")
														.length +
													"/" +
													confirmed.trials.length
												: "—"}
										</b>
										Reproduced
									</div>
									{r.proof && (
										<div>
											<b className="GOOD">Passed</b>After fix
										</div>
									)}
								</div>
							</div>
							{graph}
							<Compare left={left} right={right} />
							<div className="lower">
								<Steps />
								<Patch />
							</div>
							<Logs />
						</>
					) : (
						<>
							<h1>{tabs[tab]}</h1>
							{tab === 0 && (
								<section>
									<h3>Current project</h3>
									<button type="button" onClick={() => go(5)}>
										<GitBranch size={18} />
										{r.id} · {r.phase} · {new Date(r.created).toLocaleString()}
										<ArrowRight size={16} />
									</button>
									<p>
										Open other local investigations with bugorigin report
										&lt;run&gt;.
									</p>
								</section>
							)}
							{tab === 0 && <Projects report={r} />}
							{tab === 1 && (
								<section>
									<h3>
										<CircleDot size={16} />
										Recording checkpoints
									</h3>
									<p>
										{r.recording?.errors ?? "—"} JavaScript errors ·{" "}
										{r.recording?.paths.join(" → ")}
									</p>
									<div className="split">
										{r.recording?.frames.map((s, i) => (
											<img key={i} src={s} alt={"Checkpoint " + (i + 1)} />
										))}
									</div>
									<p>New session in a reviewed checkout</p>
									<code>bugorigin record checkout --trust</code>
								</section>
							)}
							{tab === 2 && <Editor />}
							{tab === 3 && (
								<>
									<Steps />
									<section>
										<h3>
											<Play size={16} />
											Selected replay · {short(selected)}
										</h3>
										{right?.trials.map((t, i) => (
											<div key={i} className="row">
												Attempt {i + 1} · {t.state} · {t.errors || 0} JS errors{" "}
												<code>
													{t.timeline?.map((ms) => ms + " ms").join(" → ")}
												</code>
											</div>
										))}
									</section>
									<Logs />
								</>
							)}
							{tab === 4 && (
								<>
									{graph}
									<Compare left={left} right={right} />
									<Patch />
									<section>
										<h3>Candidates</h3>
										{r.candidates.map((c) => (
											<p key={c}>
												<code>{c}</code>
											</p>
										))}
									</section>
								</>
							)}
							{tab === 6 && (
								<section>
									<h3>Report appearance</h3>
									<button type="button" onClick={() => theme(!light)}>
										Use {light ? "dark" : "light"} theme
									</button>
									<h3>Runtime</h3>
									<pre>
										{JSON.stringify(
											{
												...r.settings,
												chromium: r.scenario.browser,
												locale: "en-US",
												timezone: "UTC",
											},
											null,
											2,
										)}
									</pre>
									<button
										type="button"
										onClick={() =>
											download("case.json", JSON.stringify(r.scenario, null, 2))
										}
									>
										<Copy size={15} />
										Save scenario
									</button>
								</section>
							)}
						</>
					)}
				</article>
			</main>
		</div>
	);
}
createRoot(document.getElementById("root") as HTMLElement).render(<App />);
