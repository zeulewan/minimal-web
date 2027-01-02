import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { rollup } from "rollup";
import { MAX_BYTES, validateLists } from "../background/filter-rules.js";

export async function packageProtection(directory, manifest) {
  const raw = await readFile("docs/filters/v1.json");
  if (raw.byteLength > MAX_BYTES) throw Error("Filter data too large");
  const { version, ads, trackers } = validateLists(JSON.parse(raw));
  await mkdir(directory + "/filters");
  for (const name of ["LICENSE.txt", "v1.json"]) {
    await copyFile("docs/filters/" + name, directory + "/filters/" + name);
  }
  const build = await rollup({ input: "background/protection.js" });
  try {
    const baseline = { webkit: directory === "bundle/safari-web-extension", updatedAt: version, ads: ads.length, trackers: trackers.length };
    await build.write({
      format: "iife", file: directory + "/background/protection.js",
      intro: "const baseline = " + JSON.stringify(baseline) + ";",
    });
  } finally {
    await build.close();
  }
  const web = await rollup({ input: "content-scripts/src/web.js" });
  try {
    await web.write({ format: "iife", file: directory + "/dist/web.js" });
  } finally {
    await web.close();
  }
  if (manifest.manifest_version === 3) {
    await writeFile(directory + "/background/worker.js", 'importScripts("dearrow.js", "protection.js", "sponsors.js");\n');
  }
}
