import { matches } from "../sites.js";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { JSDOM } from "jsdom";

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
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.deepEqual(manifest.content_scripts[0].matches, matches);
  if (firefox) {
    const { gecko } = manifest.browser_specific_settings;
    assert.equal(gecko.id, "{f718b762-bd7e-47d2-901f-e9057339c52a}");
    assert.deepEqual(gecko.data_collection_permissions.required, ["none"]);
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
    ...manifest.content_scripts[0].js, ...(firefox ? resources : resources[0].resources)]) {
    assert.ok(statSync(join(base, file)).size);
  }
  assert.ok(statSync(base + ".zip").size);
  page.window.close();
  // Run the exact packaged content script, including host dispatch and teardown.
  for (const [host, site, marker] of [
    ["www.youtube.com", "youtube", "#minimal-web-youtube"],
    ["m.facebook.com", "facebook", "#mt-style-facebook"],
    ["facebook.com.example.com", undefined, null],
  ]) {
    const { window } = new JSDOM("<main></main>", { url: "https://" + host, runScripts: "outside-only" });
    const prefs = { customCss: "body { color: red }", facebookHome: "hide" };
    let change, identify;
    window.chrome = {
      storage: {
        local: { get(keys, cb) {
          assert.ok(keys.every(key => key.startsWith(site) || key === "extensionStatus"));
          cb(prefs);
        } },
        onChanged: { addListener(fn) { change = fn; } },
      },
      runtime: { onMessage: { addListener(fn) { identify = fn; } } },
    };
    const errors = [];
    window.addEventListener("error", event => errors.push(event.message));
    window.eval(read(manifest.content_scripts[0].js[0]));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(window.document.querySelector("#custom-css, #mt-main-stylesheet"), null);
    if (site) {
      let selected;
      identify("minimal-web:site", {}, value => { selected = value; });
      assert.equal(selected, site);
      for (const key of [site + "Enabled", "extensionStatus"]) {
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
