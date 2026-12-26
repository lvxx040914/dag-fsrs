import { copyFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import esbuild from "esbuild";

mkdirSync("dist", { recursive: true });
mkdirSync("demo", { recursive: true });

// 1. ESM bundle
await esbuild.build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  format: "esm",
  target: ["es2022"],
  outfile: "dist/index.mjs",
  sourcemap: false,
});

// 2. CommonJS bundle
await esbuild.build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  format: "cjs",
  target: ["es2022"],
  outfile: "dist/index.cjs",
  sourcemap: false,
});

// 3. Zero-dependency minified browser bundle (global: window.DagFsrs)
await esbuild.build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  minify: true,
  format: "iife",
  globalName: "DagFsrs",
  target: ["es2020"],
  outfile: "dist/dag-fsrs.min.js",
  sourcemap: false,
});

// Copy browser bundle into demo/ so demo is 100% self-contained
copyFileSync("dist/dag-fsrs.min.js", "demo/dag-fsrs.min.js");

// 4. Emit .d.ts declarations via TypeScript
execFileSync("./node_modules/.bin/tsc", ["--emitDeclarationOnly"], { stdio: "inherit" });

console.log("Built dist/{index.mjs,index.cjs,index.d.ts,dag-fsrs.min.js} and demo/dag-fsrs.min.js");
