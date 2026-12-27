import { useState } from "react";
import type { Report } from "../../packages/core/model";
type Entry = {
	name: string;
	phase: string;
	found: string;
	steps: number;
	checks: number;
	created: string;
};
function entry(r: Report, name: string): Entry {
	if (
		r.scenario.version !== 1 ||
		!Array.isArray(r.rows) ||
		!Array.isArray(r.scenario.steps)
	)
		throw Error();
	return {
		name,
		phase: String(r.phase),
		found: String(r.found || "—").slice(0, 8),
		steps: r.scenario.steps.length,
		checks: new Set(r.rows.map((x) => x.sha)).size,
		created: new Date(r.created).toLocaleString(),
	};
}
export function Projects({ report }: { report: Report }) {
	const [entries, update] = useState<Entry[]>([entry(report, report.id)]);
	const [error, setError] = useState("");
	return (
		<section>
			<h3>Compare local investigations</h3>
			<p>
				Select exported JSON reports from any project. They stay in this tab.
			</p>
			<input
				aria-label="Add local reports"
				type="file"
				multiple
				accept=".json"
				onChange={async (event) => {
					const files = Array.from(event.currentTarget.files || []);
					const added: Entry[] = [];
					setError("");
					for (const f of files) {
						try {
							added.push(entry(JSON.parse(await f.text()), f.name));
						} catch {
							setError("One or more files are not version 1 reports.");
						}
					}
					update((prev) => [...prev, ...added]);
				}}
			/>
			{error && <p role="alert">{error}</p>}
			{entries.map((x, i) => (
				<div className="row" key={i}>
					<strong>{x.name}</strong>
					<code>{x.found}</code>
					{x.phase} · {x.steps} steps · {x.checks} revisions
					<small>{x.created}</small>
					{i > 0 && (
						<button
							type="button"
							className="end"
							onClick={() => update(entries.filter((_, k) => k !== i))}
						>
							Remove
						</button>
					)}
				</div>
			))}
		</section>
	);
}
