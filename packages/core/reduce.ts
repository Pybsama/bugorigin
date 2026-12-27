import type { Case, Result, Trial, Reduction } from "./model";
export function classify(sha: string, trials: Trial[]): Result {
	const first = trials[0];
	if (
		!first ||
		trials.some(
			(t) => t.state !== first.state || t.signature !== first.signature,
		)
	)
		return { sha, trials, state: "INCONCLUSIVE", reason: "Attempts disagree" };
	return {
		sha,
		trials,
		state: first.state,
		reason: first.reason,
		signature: first.signature,
	};
}
// Only a matching failure on BAD and a pass on GOOD can remove a chunk.
export async function minimize(
	c: Case,
	signature: string,
	probe: (test: Case, which: "good" | "bad") => Promise<Result>,
	history: Reduction[] = [],
) {
	let steps = c.steps,
		n = 2;
	while (steps.length) {
		const chunk = Math.ceil(steps.length / n);
		let reduced = false;
		for (let i = 0; i < steps.length; i += chunk) {
			const next = steps.slice(0, i).concat(steps.slice(i + chunk));
			const candidate = { ...c, steps: next };
			const bad = await probe(candidate, "bad");
			const good = await probe(candidate, "good");
			const accepted =
				bad.state === "BAD" &&
				bad.signature === signature &&
				good.state === "GOOD";
			history.push({
				from: steps.length,
				to: next.length,
				offset: i,
				good: good.state,
				bad: bad.state,
				accepted,
			});
			if (accepted) {
				steps = next;
				n = Math.max(2, n - 1);
				reduced = true;
				break;
			}
		}
		if (!reduced) {
			if (n >= steps.length) break;
			n = Math.min(steps.length, n * 2);
		}
	}
	return { ...c, steps };
}
