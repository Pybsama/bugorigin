import { build as bundle } from "esbuild";
import { build } from "vite";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { z } from "zod";
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
mkdirSync("docs", { recursive: true });
await bundle({
	entryPoints: {
		api: "packages/api.ts",
		cli: "packages/cli/index.ts",
		runtime: "packages/core/runtime.ts",
	},
	outdir: "dist",
	outExtension: { ".js": ".mjs" },
	platform: "node",
	target: "node24",
	format: "esm",
	packages: "external",
	bundle: true,
});
const { Scenario } = await import("../dist/api.mjs");
writeFileSync(
	"docs/case.schema.json",
	JSON.stringify(z.toJSONSchema(Scenario), null, 2) + "\n",
);
await build({
	define: { "process.env.NODE_ENV": '"production"' },
	build: {
		emptyOutDir: false,
		lib: {
			entry: "apps/studio/main.tsx",
			formats: ["iife"],
			name: "Studio",
			fileName: () => "studio.js",
			cssFileName: "studio",
		},
	},
});
