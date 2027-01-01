import { readFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";
import postcss from "postcss";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const watch = process.argv.includes("--watch");
const options = {
  entryPoints: ["index.html", "popup.js"],
  outdir: "out",
  bundle: true,
  loader: { ".html": "copy", ".js": "jsx" },
  jsx: "automatic",
  target: "es2020",
  minify: !watch,
  logLevel: "info",
  plugins: [
    {
      name: "styles",
      setup(build) {
        build.onLoad({ filter: /\.css$/ }, async ({ path }) => {
          const source = await readFile(path, "utf8");
          const result = await postcss([tailwindcss(), autoprefixer()]).process(source, { from: path });
          const watchFiles = result.messages.filter((m) => m.type === "dependency").map((m) => m.file);
          const watchDirs = result.messages.filter((m) => m.type === "dir-dependency").map((m) => m.dir);
          return { contents: result.css, loader: "css", watchFiles, watchDirs };
        });
      },
    },
  ],
};

// Only ship the current static assets, including when upgrading from the old exporter.
await rm("out", { recursive: true, force: true });
if (watch) {
  const context = await esbuild.context(options);
  await context.watch();
} else {
  await esbuild.build(options);
}
