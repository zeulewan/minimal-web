const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { rollup } = require("rollup");
const path = require("node:path");

let script;
before(async () => {
  const build = await rollup({ input: path.join(__dirname, "../content-scripts/src/index.js") });
  const { output } = await build.generate({ format: "iife" });
  await build.close();
  script = output[0].code;
});

async function start(t, values = {}, route = "/home") {
  const page = new JSDOM(`<head><title>(2) Home / X</title></head><body>
    <div data-app-frame><div><div data-app-frame-nav><nav><a href="/i/money">Money</a></nav><a href="/compose/post">Post</a></div>
    <div><main><textarea>Unsent</textarea></main><aside><div><div class="sticky">
      <div id="query"><form role="search"></form></div>
      <section id="trends"><a href="/search?q=abc"></a></section>
      <section id="follow"><a href="/i/connect_people"></a></section>
      <div id="filters"><input type="radio"></div>
    </div></div></aside></div></div></div>
    <div data-slot="xds-dock-window" data-closed id="chat"><button data-slot="xds-dock-launcher" aria-label="Chat (1)"></button></div>
    <div data-slot="xds-dock-window" data-closed id="grok"><button data-slot="xds-dock-launcher"><svg data-icon="icon-logo-grok"></svg></button></div>
    <div data-slot="xds-dock-window" id="open"><button data-slot="xds-dock-launcher" aria-label="Chat"></button></div>
  </body>`, { url: "https://x.com" + route, runScripts: "outside-only" });
  const w = page.window;
  t.after(() => w.close());
  let reads = 0, listener;
  const get = sel => w.document.querySelector(sel);
  w.chrome = { runtime: { getURL: file => "moz-extension://test/" + file }, storage: {
    local: { get(keys, callback) { reads++; callback({ ...values }); } },
    onChanged: { addListener(fn) { listener = fn; } },
  } };
  w.eval(script);
  await new Promise(resolve => setTimeout(resolve, 0));
  const change = fields => {
    Object.assign(values, fields);
    return listener(Object.fromEntries(Object.entries(fields).map(([key, newValue]) => [key, { newValue }])), "local");
  };
  return { w, get, change, reads: () => reads, hidden: sel => w.getComputedStyle(get(sel)).display === "none" };
}

test("disabling and re-enabling applies in place, keeps drafts and stops DOM work", async t => {
  const { w, get, change, reads, hidden } = await start(t, { extensionStatus: "off", titleNotifications: "off" });
  const draft = get("textarea");
  assert.equal(get("#mt-main-stylesheet"), null);
  await change({ extensionStatus: "on" });
  assert.equal(w.document.title, "Home / X");
  assert.ok(hidden("nav a"));
  for (let i = 0; i < 50; i++) get("main").append(w.document.createElement("article"));
  await new Promise(resolve => setTimeout(resolve, 115));
  assert.equal(reads(), 2);
  await change({ extensionStatus: "off" });
  assert.equal(w.document.title, "(2) Home / X");
  assert.equal(get("style, #mt-main-stylesheet"), null);
  assert.equal(hidden("nav a"), false);
  await change({ moneyButton: "on" });
  assert.equal(get("style"), null);
  await change({ extensionStatus: "on" });
  assert.equal(hidden("nav a"), false);
  assert.equal(get("textarea"), draft);
  assert.equal(draft.value, "Unsent");
});

test("chat and Grok launcher settings leave open windows and Post alone", async t => {
  const { change, hidden } = await start(t);
  assert.ok(hidden("#chat"), "chat");
  assert.ok(hidden("#grok"), "grok");
  assert.ok(!hidden("#open") && !hidden('[href="/compose/post"]'));
  await change({ hideMessagesDrawer: "off", tweetButton: "off" });
  assert.ok(!hidden("#chat") && hidden("#grok") && hidden('[href="/compose/post"]'));
  await change({ hideGrokDrawer: "off", tweetButton: "on" });
  assert.ok(!hidden("#grok") && !hidden('[href="/compose/post"]'));
});

test("floating Post makes room only for visible minimized launchers as they open or close", async t => {
  const { w, get, change, hidden } = await start(t);
  const offset = () => w.getComputedStyle(w.document.body).getPropertyValue("--mt-post-bottom");
  assert.equal(offset(), "");
  await change({ hideMessagesDrawer: "off" });
  assert.equal(offset(), "96px");
  get("#chat").removeAttribute("data-closed");
  assert.equal(offset(), "");
  assert.ok(hidden("#grok"));
  get("#chat").setAttribute("data-closed", "");
  await change({ hideGrokDrawer: "off" });
  assert.equal(offset(), "164px");
  get("#grok").removeAttribute("data-closed");
  assert.equal(offset(), "96px");
  await change({ hideMessagesDrawer: "on", hideGrokDrawer: "on" });
  assert.equal(offset(), "");
  assert.ok(!hidden("#grok") && hidden("#chat"));
  get("#grok").setAttribute("data-closed", "");
  assert.ok(hidden("#grok"));
});

test("Search filters survive navigation and sidebar changes without removing any nodes", async t => {
  const { change, w, get, hidden } = await start(t, { searchBar: "off" });
  const filters = get("#filters");
  assert.ok(hidden("aside"));
  await change({ searchBar: "on" });
  assert.ok(!hidden("aside") && !hidden("#query"));
  assert.ok(hidden("#trends") && hidden("#follow"));
  await change({ trendsHomeTimeline: "on" });
  assert.ok(!hidden("#trends") && hidden("#follow"));
  w.history.pushState({}, "", "/search?q=abc");
  w.dispatchEvent(new w.PopStateEvent("popstate"));
  await new Promise(resolve => setTimeout(resolve, 110));
  assert.equal(get("#filters"), filters);
  assert.ok(!hidden("#filters") && hidden("#trends"));
});

test("an older storage response cannot overwrite newer settings", async t => {
  const { w, change, hidden } = await start(t);
  const callbacks = [];
  w.chrome.storage.local.get = (_, cb) => callbacks.push(cb);
  const early = change({ moneyButton: "off" });
  const late = change({ moneyButton: "on" });
  callbacks[1]({ moneyButton: "on" });
  callbacks[0]({ moneyButton: "off" });
  await Promise.all([early, late]);
  assert.equal(hidden("nav a"), false);
});
