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

test("Home tab controls respect live X community markers, storage changes and site disable", async t => {
  const { get, change, hidden } = await start(t, { hideForYouTimeline: "off", hideCommunityTabs: "on" });
  get("main").insertAdjacentHTML("afterbegin", `
    <header data-page-header><div role="tablist">
      <button data-pinned-timeline="following" aria-selected="true"></button>
      <button data-pinned-timeline="for-you" id="for-you"></button>
      <button data-pinned-timeline="99" id="pin"></button>
    </div></header>`);
  const settle = () => new Promise(resolve => setTimeout(resolve, 120));
  await settle();
  assert.ok(!hidden("#pin"));
  get("#pin").dataset.communityId = "99";
  await settle();
  assert.ok(hidden("#pin") && !hidden("#for-you"));
  delete get("#pin").dataset.communityId;
  await settle();
  assert.ok(!hidden("#pin"));
  await change({ hidePinnedTabs: "on" });
  assert.ok(hidden("#pin") && !hidden("#for-you"));
  await change({ xEnabled: "off" });
  assert.ok(!hidden("#pin"));
  assert.equal(get(".mt-hidden-home-tab"), null);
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

test("search and profile media settings support unwrapped controls and leave the main feed alone", async t => {
  const { get, change, hidden } = await start(t, { recentMedia: "on" }, "/alice");
  get(".sticky").insertAdjacentHTML("beforeend", `
    <form id="direct" role="search"><div data-slot="xds-combobox-input-group" style="background-color: red"></div></form>
    <a id="photos" href="/alice/media"></a>
    <section id="profile-grid"><a href="/alice/status/1/photo/1"></a></section>`);
  get("main").insertAdjacentHTML("beforeend", '<a id="post-photo" href="/alice/status/1/photo/1"></a>');
  assert.ok(!hidden("#direct") && !hidden("#photos") && !hidden("#profile-grid"));
  assert.ok(hidden("#trends") && hidden("#follow"));
  await change({ recentMedia: "off" });
  assert.ok(hidden("#photos") && hidden("#profile-grid"));
  assert.ok(!hidden("#direct") && !hidden("#post-photo"));
  await change({ searchBar: "off", recentMedia: "on" });
  assert.ok(hidden("#direct") && !hidden("#photos") && !hidden("#profile-grid"));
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

test("existing X pages follow native profile switches and ignore unrelated settings", async t => {
  const { w, get, change, reads } = await start(t, { listsButton: "on" });
  const nav = get("nav");
  nav.insertAdjacentHTML("beforeend", '<a href="/alice" aria-label="Profile"><svg data-icon="icon-person"></svg></a>');
  const profile = get('[aria-label="Profile"]');
  const shortcut = () => get('[data-mt-shortcut="lists"]');
  await new Promise(resolve => setTimeout(resolve, 110));
  assert.equal(shortcut().pathname, "/alice/lists");
  profile.href = "/bob";
  await new Promise(resolve => setTimeout(resolve, 110));
  assert.equal(shortcut().pathname, "/bob/lists");
  await change({ youtubeThumbnails: "hidden", facebookStories: "off" });
  await change({ builtInProtection: "on", blockAds: "off", blockTrackers: "off", autoUpdateFilters: "off", filterState: {} });
  assert.equal(reads(), 1);
  await change({ xEnabled: "off" });
  assert.equal(shortcut(), null);
  assert.equal(get('[aria-label="Profile"]'), profile);
  await change({ xEnabled: "on" });
  assert.equal(shortcut().pathname, "/bob/lists");
});

test("Guardian notice styles follow site pauses and leave consent choices and unrelated dialogs intact", async t => {
  const { window: w } = new JSDOM('<html class="sp-message-open"><body><article>News</article><dialog open>Sign in</dialog></body></html>', {
    url: "https://www.theguardian.com/world/article", runScripts: "outside-only",
  });
  t.after(() => w.close());
  let change;
  const state = { builtInProtection: "off", filterState: { pausedSites: [] } };
  w.chrome = { runtime: {}, storage: {
    local: { get(keys, cb) { cb(state); } },
    onChanged: { addListener(fn) { change = fn; } },
  } };
  const pause = async (...pausedSites) => {
    state.filterState.pausedSites = pausedSites;
    await change({ filterState: {} }, "local");
  };
  const doc = w.document;
  const installed = () => !!doc.querySelector("#mt-style-guardian");
  let clicks = 0;
  doc.addEventListener("click", () => clicks++);
  w.eval(script);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(installed());
  doc.body.insertAdjacentHTML("beforeend", '<div id="sp_message_container_451" role="dialog"><iframe id="sp_message_iframe_451" title="The Guardian consent message" src="https://sourcepoint.theguardian.com/index.html?test"></iframe></div>');
  const notice = doc.getElementById("sp_message_container_451");
  const frame = notice.querySelector("iframe");
  const hidden = () => w.getComputedStyle(notice).display === "none";
  assert.ok(hidden());
  assert.notEqual(w.getComputedStyle(doc.querySelector("dialog")).display, "none");
  frame.title = "Privacy settings";
  assert.ok(!hidden());
  frame.title = "The Guardian consent message";
  frame.src = "https://sourcepoint.theguardian.com.example.org/index.html";
  assert.ok(!hidden());
  frame.src = "https://sourcepoint.theguardian.com/index.html";
  assert.ok(hidden());
  await pause("theguardian.com");
  assert.ok(!installed() && !hidden());
  await pause("another.example");
  assert.ok(installed() && hidden());
  await pause("www.theguardian.com");
  assert.ok(!installed());
  await pause();
  assert.ok(installed());
  assert.equal(doc.cookie, "");
  assert.equal(clicks, 0);
  assert.equal(doc.querySelector("article").textContent, "News");
  assert.equal(doc.querySelectorAll("#mt-style-guardian").length, 1);
});
