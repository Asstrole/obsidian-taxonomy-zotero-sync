// Bundles src/main.js plus src/core/*.js and src/ui/*.js into main.js.
// Obsidian, Electron, and CodeMirror modules stay external; zero static Node built-ins.
import fs from "node:fs";
import esbuild from "esbuild";

if (!fs.existsSync("src/main.js")) {
  console.error("[build] src/main.js not found.");
  process.exit(1);
}

await esbuild.build({
  entryPoints: ["src/main.js"],
  bundle: true,
  format: "cjs",
  platform: "browser",
  target: "es2020",
  minify: true,
  keepNames: true,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*"],
  banner: { js: "/* Taxonomy Zotero Sync (MIT) - bundled build */" },
  outfile: "main.js",
  logLevel: "info",
});
