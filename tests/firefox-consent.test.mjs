import { before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { JSDOM } from "jsdom";
import { firefoxContent, firefoxManifest } from "../scripts/firefox-consent.js";
import { safariManifest } from "../scripts/safari-manifest.js";

const types = ["websiteContent", "browsingActivity"];
const settle = () => new Promise(resolve => setImmediate(resolve));
let content;
before(async () => { content = (await firefoxContent()).output[0].code; });

function event() {
  const listeners = new Set();
  return {
    addListener: fn => listeners.add(fn),
    emit: (...args) => Promise.all([...listeners].map(fn => fn(...args))),
  };
}

function setup(t, granted, selected = "random") {
  const { window } = new JSDOM('<div id="root"></div><a id="thumbnail" href="/watch?v=abcdefghijk"><img></a>',
    { url: "https://www.youtube.com/results?search_query=test", runScripts: "outside-only" });
  t.after(async () => {
    await storage.local.set({ extensionStatus: "off" });
    window.close();
  });
  const values = { youtubeThumbnails: selected };
  const image = window.document.querySelector("img");
  const storage = {
    onChanged: event(),
    local: {
      get(keys, callback) {
        if (callback) callback({ ...values });
        return Promise.resolve({ ...values });
      },
      set(changes) {
        Object.assign(values, changes);
        return storage.onChanged.emit(changes, "local");
      },
    },
  };
  const permissions = {
    onAdded: event(), onRemoved: event(),
    getAll: async () => ({ data_collection: granted }),
    requests: [],
    request: async args => { permissions.requests.push(args); return false; },
  };
  const runtime = { id: "test", onInstalled: event(), onStartup: event(), onMessage: event() };
  runInNewContext(readFileSync("firefox/background.js", "utf8"), { browser: { runtime, permissions, storage } });
  // Firefox content scripts do not see the permissions API.
  window.browser = { runtime: { sendMessage: async msg => (await runtime.onMessage.emit(msg, { id: runtime.id }))[0] } };
  window.chrome = { runtime: { onMessage: event() }, storage };
  return { window, image, runtime, storage, permissions, values };
}

test("Firefox changes leave Safari's shared MV2 base manifest intact", () => {
  const base = {
    background: { scripts: ["background/dearrow.js"], persistent: false },
    browser_specific_settings: { gecko: { id: "test", data_collection_permissions: { required: ["none"] } } },
    options_ui: { page: "index.html", open_in_tab: true },
  };
  const before = safariManifest(base);
  const firefox = firefoxManifest(base);
  assert.deepEqual(firefox.browser_specific_settings.gecko.data_collection_permissions, { required: ["none"], optional: types });
  assert.deepEqual(firefox.background.scripts, ["background/dearrow.js", "background/stills.js"]);
  assert.deepEqual(safariManifest(base), before);
  assert.deepEqual(base.background.scripts, ["background/dearrow.js"]);
});

test("Firefox requires both permissions and keeps local thumbnail modes on older versions", async t => {
  for (const granted of [undefined, [], [types[0]], [types[1]]]) {
    const { window, image, runtime, storage, values, permissions } = setup(t, granted);
    window.eval(content);
    await settle();
    assert.equal(image.srcset, "");
    assert.equal(permissions.requests.length, 0);
    await runtime.onStartup.emit();
    assert.equal(values.youtubeThumbnails, "original");
    await storage.local.set({ youtubeThumbnails: "hidden" });
    assert.equal(window.getComputedStyle(image).display, "none");
    await runtime.onInstalled.emit();
    assert.equal(values.youtubeThumbnails, "hidden");
    await storage.local.set({ youtubeThumbnails: "grayscale" });
    assert.equal(window.getComputedStyle(image).filter, "grayscale(1)");
    assert.equal(image.srcset, "");
  }
});

test("Firefox revocation restores the tab and prevents further requests", async t => {
  const { window, image, permissions, values } = setup(t, types);
  window.eval(content);
  await settle();
  assert.match(image.srcset, /\/abcdefghijk\/hq[123]\.jpg$/);
  await permissions.onRemoved.emit({ data_collection: ["unrelated"] });
  assert.equal(values.youtubeThumbnails, "random");
  permissions.getAll = async () => ({ data_collection: [types[0]] });
  await permissions.onRemoved.emit({ data_collection: [types[1]] });
  assert.equal(values.youtubeThumbnails, "original");
  assert.equal(image.srcset, "");
  image.parentElement.href = "/watch?v=123456789_-";
  await settle();
  assert.equal(image.srcset, "");
});

test("Firefox revocation disables SponsorBlock without changing local thumbnails", async t => {
  const { permissions, values, storage, runtime } = setup(t, types, "hidden");
  await storage.local.set({ youtubeSponsorBlock: "on" });
  await runtime.onStartup.emit();
  assert.equal(values.youtubeSponsorBlock, "on");
  await permissions.onRemoved.emit({ data_collection: [types[0]] });
  assert.equal(values.youtubeSponsorBlock, "off");
  assert.equal(values.youtubeThumbnails, "hidden");
  permissions.getAll = async () => ({ data_collection: [types[1]] });
  await storage.local.set({ youtubeSponsorBlock: "on" });
  await runtime.onInstalled.emit();
  assert.equal(values.youtubeSponsorBlock, "off");
});

test("Firefox ignores obsolete grants, failed messages and cached-page grants", async t => {
  const { window, image, storage, permissions } = setup(t, types);
  let accept;
  permissions.getAll = () => new Promise(resolve => { accept = resolve; });
  window.eval(content);
  await settle();
  await storage.local.set({ youtubeThumbnails: "original" });
  accept({ data_collection: types });
  await settle();
  assert.equal(image.srcset, "");
  permissions.getAll = async () => ({ data_collection: types });
  await storage.local.set({ youtubeThumbnails: "random" });
  await settle();
  assert.match(image.srcset, /\/abcdefghijk\/hq[123]\.jpg$/);
  window.dispatchEvent(new window.PageTransitionEvent("pagehide", { persisted: true }));
  assert.equal(image.srcset, "");
  window.browser.runtime.sendMessage = async () => { throw new Error("event page unavailable"); };
  window.dispatchEvent(new window.PageTransitionEvent("pageshow", { persisted: true }));
  await settle();
  assert.equal(image.srcset, "");
});

test("Firefox requests permission only from the explicit popup button, including after a decline", async t => {
  const { window, permissions, values } = setup(t, [], "grayscale");
  window.browser.permissions = permissions;
  const doc = window.document;
  window.eval(readFileSync("firefox/popup.js", "utf8"));
  doc.getElementById("root").innerHTML = `
    <select id="youtubeThumbnails"><option value="grayscale">Grayscale</option><option value="random">Random video still</option></select>
    <p id="youtubeThumbnails-hint">Each request shares the video ID and your IP address with YouTube.</p>`;
  await settle();
  const random = doc.querySelector('[value="random"]');
  const button = doc.querySelector("#stills-consent button");
  assert.ok(random.disabled && !button.hidden);
  assert.ok(!doc.querySelector('[value="grayscale"]').disabled);
  assert.equal(permissions.requests.length, 0);
  button.click();
  assert.deepEqual([...permissions.requests[0].data_collection], types);
  await settle();
  assert.ok(random.disabled && !button.hidden);
  permissions.request = async () => {
    permissions.getAll = async () => ({ data_collection: types });
    return true;
  };
  button.click();
  await settle();
  assert.ok(!random.disabled && button.hidden);
  assert.equal(values.youtubeThumbnails, "grayscale");
  permissions.getAll = async () => ({});
  await permissions.onRemoved.emit({ data_collection: types });
  assert.ok(random.disabled && button.hidden);
  assert.match(doc.getElementById("stills-status").textContent, /Update Firefox/);
});
