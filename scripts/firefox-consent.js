// SPDX-License-Identifier: MIT
import { copyFile, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { rollup } from "rollup";

export function firefoxManifest(manifest) {
  const gecko = manifest.browser_specific_settings.gecko;
  return {
    ...manifest,
    background: { ...manifest.background, scripts: [...manifest.background.scripts, "background/stills.js"] },
    browser_specific_settings: {
      ...manifest.browser_specific_settings,
      gecko: {
        ...gecko,
        data_collection_permissions: { required: ["none"], optional: ["websiteContent", "browsingActivity"] },
      },
    },
  };
}

// Resolve the Firefox adapter at the module boundary. No rewriting of the
// generated JavaScript or replacement of privileged browser APIs is needed.
export async function firefoxContent() {
  const sites = resolve("content-scripts/src/sites");
  const adapter = resolve("firefox/thumbnails.js");
  const build = await rollup({
    input: "content-scripts/src/index.js",
    plugins: [{
      name: "firefox-still-consent",
      resolveId(id, importer) {
        if (importer === resolve(sites, "youtube.js") && id === "./youtubeThumbnails.js") return adapter;
      },
    }],
  });
  try {
    if (!build.watchFiles.includes(adapter)) throw new Error("Missing Firefox thumbnail permission check");
    return await build.generate({ format: "es", file: "main.js", sourcemap: true });
  } finally {
    await build.close();
  }
}

export async function packageFirefoxConsent(directory) {
  const { output } = await firefoxContent();
  for (const file of output) {
    await writeFile(`${directory}/dist/${file.fileName}`, file.type === "chunk" ? file.code : file.source);
  }
  await copyFile("firefox/background.js", `${directory}/background/stills.js`);
  await copyFile("firefox/popup.js", `${directory}/stills.js`);
  const page = `${directory}/index.html`;
  const html = await readFile(page, "utf8");
  const popup = '<script src="./popup.js" defer></script>';
  if (!html.includes(popup)) throw new Error("Missing popup entry point");
  await writeFile(page, html.replace(popup, `<script src="./stills.js" defer></script>\n    ${popup}`));
}
