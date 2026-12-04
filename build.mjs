import { build } from "esbuild";

const worker = await build({
  entryPoints: ["src/phase-worker.mjs"],
  bundle: true, minify: true, write: false, external: ["node:module"],
  loader: { ".wasm": "binary" },
});
await build({
  entryPoints: ["src/grain-3d.js"],
  bundle: true, minify: true, format: "iife", globalName: "Grain3D", outfile: "grain-3d.bundle.js",
  plugins: [{
    name: "embed-phase-worker",
    setup(plugin) {
      plugin.onResolve({ filter: /^phase-worker-source$/ }, () => ({ path: "phase-worker", namespace: "embedded" }));
      plugin.onLoad({ filter: /.*/, namespace: "embedded" }, () => ({ contents: worker.outputFiles[0].text, loader: "text" }));
    },
  }],
});

