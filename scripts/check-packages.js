import { matches } from "../sites.js";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { JSDOM } from "jsdom";
import zipper from "zip-local";

async function checkDeArrow(archive, manifest, firefox) {
  const worker = "background/dearrow.js";
  assert.deepEqual(manifest.background, firefox
    ? { scripts: [worker, "background/protection.js", "background/sponsors.js", "background/stills.js"], persistent: false }
    : { service_worker: "background/worker.js" });
  const prefix = "data/dearrow/";
  const files = Array.from({ length: 64 }, (_, index) => prefix + String(index).padStart(2, "0") + ".json");
  const license = prefix + "LICENSE.txt";
  assert.deepEqual(archive.contents().filter(file => file.startsWith(prefix)).sort(), [...files, license]);
  for (const file of [worker, license, ...files]) {
    assert.ok(archive.read(file, "buffer").equals(readFileSync(file)), `Stale packaged file: ${file}`);
  }
  assert.ok(archive.read(license, "text").trim(), "Missing DeArrow license");

  // Ask the packaged worker for one real title from every bucket. No network
  // or browser APIs are available beyond the extension's own archived files.
  const samples = files.map(file => {
    const entry = Object.entries(JSON.parse(archive.read(file, "text")))[0];
    assert.ok(entry, `Empty DeArrow file: ${file}`);
    return entry;
  });
  let listener;
  const runtime = {
    id: "test",
    getURL: file => `extension://test/${file}`,
    onMessage: { addListener(fn) { listener = fn; } },
  };
  const resources = new Map(files.map(file => [runtime.getURL(file), file]));
  runInNewContext(archive.read(worker, "text"), {
    [firefox ? "browser" : "chrome"]: { runtime },
    async fetch(url) {
      const file = resources.get(url);
      if (!file) throw new Error("Expected a local DeArrow bucket");
      return { ok: true, json: async () => JSON.parse(archive.read(file, "text")) };
    },
  }, { filename: worker });
  const ids = samples.map(([id]) => id);
  const titles = await new Promise(resolve => {
    assert.equal(listener({ type: "minimal-web:dearrow", ids }, { id: runtime.id }, resolve), true);
  });
  assert.deepEqual({ ...titles }, Object.fromEntries(samples));
}

const builds = [];
for (const target of ["firefox", "chrome"]) {
  const base = join("bundle", target);
  const read = file => readFileSync(join(base, file), "utf8");
  const manifest = JSON.parse(read("manifest.json"));
  builds.push(manifest);
  const firefox = target === "firefox";
  assert.equal(manifest.manifest_version, firefox ? 2 : 3);
  assert.equal(manifest.name, "Minimal Web");
  assert.equal(manifest.short_name, manifest.name);
  assert.deepEqual(manifest.permissions, ["storage", "alarms", "declarativeNetRequest", "activeTab"]);
  for (const key of ["host_permissions", "optional_permissions", "optional_host_permissions"]) {
    assert.deepEqual(manifest[key] ?? [], []);
  }
  assert.equal(manifest.content_scripts.length, 2);
  assert.deepEqual(manifest.content_scripts[1], {
    run_at: "document_end", matches: ["http://*/*", "https://*/*"], js: ["dist/web.js"],
  });
  assert.deepEqual(manifest.content_scripts[0].matches, matches);
  if (firefox) {
    const { gecko } = manifest.browser_specific_settings;
    assert.equal(gecko.id, "{f718b762-bd7e-47d2-901f-e9057339c52a}");
    assert.deepEqual(gecko.data_collection_permissions, {
      required: ["none"], optional: ["websiteContent", "browsingActivity"],
    });
  }
  const action = manifest.action || manifest.browser_action;
  assert.equal(action.default_popup, manifest.options_ui.page);
  const page = new JSDOM(read(action.default_popup));
  const assets = [...page.window.document.querySelectorAll("script, link[rel=stylesheet]")];
  assert.ok(assets.some(asset => asset.tagName === "SCRIPT"));
  for (const asset of assets) {
    const file = asset.getAttribute("src") || asset.getAttribute("href");
    assert.match(file, /^(\.\/)?[\w.-]+\.(css|js)$/);
    assert.ok(read(file).length);
  }
  const resources = manifest.web_accessible_resources;
  for (const file of [...Object.values(manifest.icons), ...Object.values(action.default_icon),
    ...manifest.content_scripts.flatMap(script => script.js), ...(firefox ? resources : resources[0].resources)]) {
    assert.ok(statSync(join(base, file)).size);
  }
  const archive = zipper.sync.unzip(base + ".zip").memory();
  assert.deepEqual(JSON.parse(archive.read("manifest.json", "text")), manifest);
  assert.equal(archive.read("index.html", "text"), read("index.html"));
  assert.deepEqual([...page.window.document.scripts].map(script => script.getAttribute("src")),
    firefox ? ["./stills.js", "./popup.js"] : ["./popup.js"]);
  for (const [file, source] of [["background/stills.js", "firefox/background.js"], ["stills.js", "firefox/popup.js"]]) {
    assert.equal(archive.contents().includes(file), firefox);
    if (firefox) assert.equal(archive.read(file, "text"), readFileSync(source, "utf8"));
  }
  const content = archive.read(manifest.content_scripts[0].js[0], "text");
  const web = archive.read("dist/web.js", "text");
  assert.equal(web, read("dist/web.js"));
  assert.ok(web.includes("cookiePausedSites"));
  assert.doesNotMatch(web, /minimal-web:sponsors|customCss|document\.cookie|fetch\(/);
  assert.equal(content.includes("minimal-web:stills-allowed"), firefox);
  await checkDeArrow(archive, manifest, firefox);
  assert.equal(archive.read("background/sponsors.js", "text"), readFileSync("background/sponsors.js", "utf8"));
  assert.ok(content.includes("minimal-web:sponsors"));
  for (const file of ["filters/v1.json", "filters/LICENSE.txt"]) {
    assert.equal(archive.read(file, "text"), readFileSync("docs/" + file, "utf8"));
  }
  assert.ok(archive.read("background/protection.js", "text").includes("updateDynamicRules"));
  if (!firefox) assert.equal(archive.read("background/worker.js", "text"),
    'importScripts("dearrow.js", "protection.js", "sponsors.js");\n');
  page.window.close();
  // Run the exact packaged content script, including host dispatch and teardown.
  for (const [host, site, marker] of [
    ["www.youtube.com", "youtube", "#minimal-web-youtube"],
    ["m.facebook.com", "facebook", "#mt-style-facebook"],
    ["www.theguardian.com", "web", "#mt-style-guardian"],
    ["www.theguardian.com.example.com", undefined, null],
    ["facebook.com.example.com", undefined, null],
  ]) {
    const { window } = new JSDOM("<main></main>", { url: "https://" + host, runScripts: "outside-only" });
    const prefs = { customCss: "body { color: red }", facebookHome: "hide" };
    let change, identify;
    window.chrome = {
      storage: {
        local: { get(keys, cb) {
          if (site === "web") assert.deepEqual([...keys], ["extensionStatus", "filterState"]);
          else assert.ok(keys.every(key => key.startsWith(site) || key === "extensionStatus"));
          cb(prefs);
        } },
        onChanged: { addListener(fn) { change = fn; } },
      },
      runtime: { onMessage: { addListener(fn) { identify = fn; } } },
    };
    const errors = [];
    window.addEventListener("error", event => errors.push(event.message));
    window.eval(content);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(window.document.querySelector("#custom-css, #mt-main-stylesheet"), null);
    if (site) {
      let selected;
      identify("minimal-web:site", {}, value => { selected = value; });
      assert.deepEqual({ ...selected }, { site, host });
      for (const key of site === "web" ? ["extensionStatus"] : [site + "Enabled", "extensionStatus"]) {
        assert.ok(window.document.querySelector(marker));
        prefs[key] = "off";
        await change({ [key]: {} }, "local");
        assert.equal(window.document.querySelector(marker), null);
        prefs[key] = "on";
        await change({ [key]: {} }, "local");
        assert.ok(window.document.querySelector(marker));
      }
      prefs.extensionStatus = "off";
      await change({ extensionStatus: {} }, "local");
    } else {
      assert.equal(change, undefined);
      assert.equal(identify, undefined);
    }
    window.close();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(errors, []);
  }
  console.log(target, manifest.version, "package OK");
}
assert.equal(builds[0].version, builds[1].version);
