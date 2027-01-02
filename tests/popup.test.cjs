const { test, before, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const path = require("path");
const Module = require("module");
const popup = path.resolve(__dirname, "../popup");
const React = require(path.join(popup, "node_modules/react"));
const ReactDOM = require(path.join(popup, "node_modules/react-dom"));
const { act, Simulate } = require(path.join(popup, "node_modules/react-dom/test-utils"));
const esbuild = require(path.join(popup, "node_modules/esbuild"));
let api, dom, saved, writes, listeners, container;
before(async () => {
  const { outputFiles } = await esbuild.build({
    stdin: {
      contents: `export {default as useStorageKeyState, SettingsContext, usePreferences} from "./utilities/useStorageKeyState";
        export {defaultPreferences, mobileProtection} from "../storage-keys";
        export {default as Main} from "./components/Main";`,
      resolveDir: popup,
    },
    bundle: true,
    write: false,
    platform: "node",
    format: "cjs",
    external: ["react", "react-dom"],
    loader: { ".js": "jsx" },
    jsx: "automatic",
    plugins: [
      {
        name: "stub-editor",
        setup(build) {
          // Substitute only the editor widget. Exercise the real section and storage hook.
          build.onResolve({ filter: /^@(uiw\/react-codemirror|codemirror\/lang-css)$/ }, ({ path }) => ({ path, namespace: "editor" }));
          build.onLoad({ filter: /.*/, namespace: "editor" }, ({ path }) => ({
            loader: "jsx",
            contents:
              path === "@codemirror/lang-css"
                ? "export const css=()=>[]"
                : 'export default function Editor({value,onChange}){return <textarea value={value} onChange={e=>onChange(e.target.value)} aria-label="CSS" />}',
          }));
        },
      },
    ],
  });
  const filename = path.join(__dirname, "popup.generated.cjs");
  const mod = new Module(filename);
  mod.paths = Module._nodeModulePaths(popup);
  mod._compile(outputFiles[0].text, filename);
  api = mod.exports;
});
beforeEach(() => {
  dom = new JSDOM('<div id="root"></div>', { url: "https://popup.invalid", pretendToBeVisual: true });
  global.window = dom.window;
  global.document = dom.window.document;
  container = document.getElementById("root");
  saved = {};
  writes = [];
  listeners = new Set();
  global.chrome = {
    runtime: { lastError: undefined },
    storage: {
      onChanged: { addListener: (fn) => listeners.add(fn), removeListener: (fn) => listeners.delete(fn) },
      local: {
        get(keys, cb) {
          queueMicrotask(() => cb(Object.fromEntries(keys.filter((k) => k in saved).map((k) => [k, saved[k]]))));
        },
        set(values, cb) {
          const changes = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { oldValue: saved[key], newValue: value }]));
          Object.assign(saved, values);
          writes.push(values);
          listeners.forEach((fn) => fn(changes, "local"));
          cb();
        },
      },
    },
  };
});
afterEach(() => {
  act(() => {
    ReactDOM.unmountComponentAtNode(container);
  });
  dom.window.close();
});
async function mount(component = React.createElement(api.Main)) {
  await act(async () => {
    ReactDOM.render(component, container);
    await Promise.resolve();
  });
}
const byId = (id) => document.getElementById(id);
const click = async (element) =>
  act(async () => {
    element.click();
  });
const tab = async (index) => click(byId("tab-" + index));
const change = async (element, value) =>
  act(async () => {
    Simulate.change(element, { target: { value } });
  });
const unmount = () =>
  act(() => {
    ReactDOM.unmountComponentAtNode(container);
  });

function mockProtection(overrides = {}) {
  const messages = [];
  const status = { available: true, updatedAt: Date.UTC(2026, 0, 5), checkedAt: 0, ads: 31000, trackers: 12000, pausedSites: [], cookiePausedSites: [], ...overrides };
  chrome.runtime.sendMessage = (message, callback) => {
    messages.push(message);
    if (message.type === "minimal-web:pause-site") {
      assert.ok(["network", "cookies"].includes(message.scope));
      const key = message.scope === "cookies" ? "cookiePausedSites" : "pausedSites";
      status[key] = message.paused ? [...status[key], message.host] : status[key].filter((host) => host !== message.host);
    }
    if (message.type === "minimal-web:update-filters") status.checkedAt = Date.now();
    queueMicrotask(() => callback({ ...status }));
  };
  return messages;
}

test("opening settings hydrates once without rewriting saved preferences", async () => {
  saved.homeButton = "off";
  saved.navigationButtonsLabels = "hover";
  saved.timelineWidth = 650;
  const get = chrome.storage.local.get;
  let reads = 0;
  chrome.storage.local.get = (...args) => {
    reads++;
    get(...args);
  };
  await mount();
  assert.equal(byId("timelineWidth").value, "650");
  assert.equal(container.querySelector("output").textContent, "650 px");
  await tab(1);
  assert.equal(byId("homeButton").getAttribute("aria-pressed"), "false");
  assert.ok(container.querySelector('input[value="hover"]').checked);
  await tab(2);
  await tab(3);
  await tab(0);
  assert.equal(reads, 1);
  assert.equal(listeners.size, 1);
  assert.equal(writes.length, 0);
});

test("local storage updates reach mounted controls and unsubscribe on close", async () => {
  await mount();
  const notify = (changes, area = "local") => act(() => listeners.forEach((fn) => fn(changes, area)));
  notify({ stickyHeader: { newValue: "off" } }, "sync");
  assert.ok(byId("stickyHeader").checked);
  notify({ stickyHeader: { newValue: "off" }, timelineWidth: { newValue: 800 }, tweetButtonPosition: { newValue: "sidebar" } });
  assert.ok(!byId("stickyHeader").checked);
  assert.equal(byId("timelineWidth").value, "800");
  notify({ timelineWidth: { oldValue: 800 } });
  assert.equal(byId("timelineWidth").value, "700");
  await tab(2);
  assert.ok(container.querySelector('input[value="sidebar"]').checked);
  unmount();
  assert.equal(listeners.size, 0);
  assert.equal(writes.length, 0);
});

test("a user change and a storage event both win over a delayed initial read", async () => {
  let initialCallback;
  chrome.storage.local.get = (keys, cb) => {
    initialCallback = cb;
  };
  function Provider() {
    return React.createElement(api.SettingsContext.Provider, { value: api.usePreferences() }, React.createElement(Control));
  }
  function Control() {
    const [home, setHome] = api.useStorageKeyState("homeButton");
    const [profile] = api.useStorageKeyState("profileButton");
    return React.createElement("button", { onClick: () => setHome(false) }, String(home) + String(profile));
  }
  await mount(React.createElement(Provider));
  await click(container.querySelector("button"));
  act(() => listeners.forEach((fn) => fn({ profileButton: { newValue: "off" } }, "local")));
  await act(async () => {
    initialCallback({ homeButton: "on", profileButton: "on" });
  });
  assert.equal(container.textContent, "falsefalse");
  assert.deepEqual(writes, [{ homeButton: "off" }]);
});

test("all settings are reachable and persist with their original storage keys", async () => {
  mockProtection();
  await mount();
  for (const i of [0, 1, 2]) {
    await tab(i);
    const panel = byId("panel-" + i);
    for (const toggle of panel.querySelectorAll('[role="switch"], button[aria-pressed]')) {
      await click(toggle);
      assert.equal(saved[toggle.id], api.defaultPreferences[toggle.id] === "on" ? "off" : "on", toggle.id);
    }
    for (const choice of panel.querySelectorAll('input[type="radio"]:not(:checked)')) {
      await click(choice);
      assert.equal(saved[choice.name], choice.value);
    }
  }
  await click(byId("extensionStatus"));
  assert.equal(saved.extensionStatus, "off");
  await tab(0);
  await change(byId("timelineWidth"), "750");
  assert.equal(saved.timelineWidth, 750);
  assert.equal(container.querySelector("output").textContent, "750 px");
  await click(container.querySelector("fieldset input"));
  await tab(3);
  await change(container.querySelector("textarea"), "body {}");
  // Freeze the 0.6 keys separately from today's defaults. A removed feature
  // must fail this check even when both its current UI and default disappear.
  const minimalX = [
    "extensionStatus", "timelineWidth", "timelineBorders", "tweetBorders", "stickyHeader",
    "followingTimeline", "hideForYouTimeline", "hideViewCount", "recentMedia", "trendsHomeTimeline",
    "removePromotedPosts", "removeTopicsToFollow", "removeTimelineTabs", "followCount", "replyCount",
    "retweetCount", "likeCount", "sidebarLogo", "navigationButtonsLabels", "navigationCenter",
    "unreadCountBadge", "hideGrokDrawer", "hideMessagesDrawer", "interFont", "searchBar",
    "transparentSearch", "titleNotifications", "tweetButton", "tweetButtonPosition", "homeButton",
    "exploreButton", "notificationsButton", "messagesButton", "grokButton", "followingButton",
    "creatorStudioButton", "xPremiumButton", "listsButton", "bookmarksButton", "moreButton",
    "jobsButton", "communitiesButton", "articles", "topicsButton", "verifiedOrgsButton",
    "profileButton", "customCss",
  ];
  for (const key of minimalX) assert.ok(Object.hasOwn(saved, key), key);
  for (const name of ["youtube", "facebook", "web"]) {
    await click(byId("site-" + name));
    if (name === "web") await click(byId("builtInProtection"));
    for (const toggle of container.querySelectorAll('main [role="switch"]:not(#builtInProtection)')) await click(toggle);
    for (const choice of container.querySelectorAll('main input[type="radio"]:not(:checked)')) await click(choice);
    for (const select of container.querySelectorAll("main select")) await change(select, select.options[1].value);
  }
  assert.deepEqual(Object.keys(saved).sort(), Object.keys(api.defaultPreferences).sort());
  unmount();
  await mount();
  assert.equal(byId("timelineWidth").value, "750");
  assert.equal(byId("extensionStatus").checked, false);
  assert.ok(container.querySelector("fieldset input").checked);
  await tab(1);
  assert.equal(byId("homeButton").getAttribute("aria-pressed"), "false");
  assert.ok(container.querySelector('input[value="always"]').checked);
  await tab(2);
  assert.ok(container.querySelector('input[value="sidebar"]').checked);
});

test("X community tabs and all pinned tabs are separate opt-ins, independent of the navigation link", async () => {
  await mount();
  for (const key of ["hideCommunityTabs", "hidePinnedTabs"]) {
    const toggle = byId(key);
    assert.equal(toggle.checked, false);
    await click(toggle);
    assert.equal(saved[key], "on");
    assert.match(byId(toggle.getAttribute("aria-describedby")).textContent, /pinned tabs|lists and communities/i);
  }
  assert.deepEqual(writes, [{ hideCommunityTabs: "on" }, { hidePinnedTabs: "on" }]);
  await tab(1);
  assert.equal(byId("communitiesButton").getAttribute("aria-pressed"), "true");
});

test("YouTube hides thumbnails by default and keeps title options independent", async () => {
  await mount();
  await click(byId("site-youtube"));
  const thumbnails = byId("youtubeThumbnails");
  const titles = byId("youtubeTitles");
  assert.equal(thumbnails.value, "hidden");
  assert.equal(titles.value, "original");
  assert.equal(thumbnails.getAttribute("aria-describedby"), null);
  assert.ok(byId("youtubeThumbnails-hint").hidden);
  assert.ok(container.querySelector('main a[href$="privacy.html#youtube"]'));
  assert.equal(writes.length, 0);
  for (const [control, options] of [
    [thumbnails, ["original", "grayscale", "hidden", "random"]],
    [titles, ["original", "clean", "dearrow"]],
  ]) {
    assert.deepEqual(Array.from(control.options, (option) => option.value), options);
    for (const value of options.slice(1)) {
      await change(control, value);
      assert.equal(control.value, value);
      assert.deepEqual(writes.at(-1), { [control.id]: value });
    }
  }
  unmount();
  await mount();
  await click(byId("site-youtube"));
  assert.equal(byId("youtubeThumbnails").value, "random");
  const hint = byId(byId("youtubeThumbnails").getAttribute("aria-describedby"));
  assert.ok(!hint.hidden);
  assert.match(hint.textContent, /YouTube.*video ID.*IP address/i);
  assert.equal(byId("youtubeTitles").value, "dearrow");
  await change(byId("youtubeTitles"), "original");
  assert.equal(saved.youtubeThumbnails, "random");
  assert.equal(saved.youtubeTitles, "original");
});

test("the combined checkbox reflects all four counts including legacy values", async () => {
  Object.assign(saved, { allVanity: "hide", likeCount: "hide", replyCount: "off", followCount: "on", retweetCount: "show" });
  await mount();
  const master = container.querySelector("fieldset input");
  assert.equal(master.indeterminate, true);
  assert.ok(byId("replyCount").checked);
  assert.ok(!byId("followCount").checked);
  await click(master);
  assert.deepEqual(writes, [{ likeCount: "hide", retweetCount: "hide", replyCount: "hide", followCount: "hide" }]);
  assert.equal(master.indeterminate, false);
  assert.ok(master.checked);
  await click(byId("likeCount"));
  assert.equal(saved.likeCount, "show");
  assert.equal(master.indeterminate, true);
  await click(byId("likeCount"));
  assert.ok(master.checked);
  await click(master);
  assert.deepEqual(writes.at(-1), { likeCount: "show", retweetCount: "show", replyCount: "show", followCount: "show" });
  assert.ok(!master.checked && !master.indeterminate);
});

test("all hidden navigation links stay hidden until explicitly restored", async () => {
  await mount();
  await tab(1);
  const links = container.querySelectorAll("button[aria-pressed]");
  assert.equal(links.length, 20);
  for (const link of links) saved[link.id] = "off";
  unmount();
  await mount();
  await tab(1);
  assert.match(container.textContent, /All links are hidden/);
  assert.equal(writes.length, 0);
  for (const id of ["callsButton", "moneyButton", "historyButton", "messagesButton"]) {
    await click(byId(id));
    assert.equal(saved[id], "on");
  }
  assert.doesNotMatch(container.textContent, /All links are hidden/);
  assert.equal(byId("homeButton").getAttribute("aria-pressed"), "false");
});

test("keyboard navigation keeps the visible panel and tab focus in sync", async () => {
  await mount();
  for (const [from, key, to] of [
    [0, "ArrowRight", 1],
    [1, "End", 3],
    [3, "Home", 0],
    [0, "ArrowLeft", 3],
  ]) {
    act(() => {
      Simulate.keyDown(byId("tab-" + from), { key });
    });
    assert.equal(byId("tab-" + to), document.activeElement);
    assert.equal(byId("tab-" + to).getAttribute("aria-selected"), "true");
    assert.equal(byId("panel-" + to).hidden, false);
    assert.equal(byId("panel-" + from).hidden, true);
  }
});

test("CSS saves immediately and survives tab changes and popup close", async () => {
  await mount();
  await tab(3);
  const value = "body { color: red; }";
  act(() => {
    Simulate.change(container.querySelector("textarea"), { target: { value } });
  });
  assert.equal(saved.customCss, value);
  unmount();
  await mount();
  await tab(3);
  assert.equal(container.querySelector("textarea").value, value);
  await tab(0);
  await tab(3);
  assert.equal(container.querySelector("textarea").value, value);
  await change(container.querySelector("textarea"), "");
  assert.equal(saved.customCss, "");
});

test("a delayed echo of an earlier CSS edit cannot erase later input", async () => {
  const writes = [];
  chrome.storage.local.set = (values, cb) => {
    writes.push({ values, cb });
  };
  await mount();
  await tab(3);
  const editor = container.querySelector("textarea");
  await change(editor, "a");
  await change(editor, "ab");
  for (const { values, cb } of writes) {
    await act(async () => {
      listeners.forEach((fn) => fn({ customCss: { newValue: values.customCss } }, "local"));
      cb();
    });
    assert.equal(editor.value, "ab");
  }
});

test("the Following hint tracks For you visibility and is linked to its switch", async () => {
  saved.hideForYouTimeline = "on";
  await mount();
  const toggle = byId("hideForYouTimeline");
  const hintId = toggle.getAttribute("aria-describedby");
  assert.match(byId(hintId).textContent, /Following can still show reposts and suggestions/);
  await click(toggle);
  assert.equal(toggle.hasAttribute("aria-describedby"), false);
  assert.equal(byId(hintId), null);
  await click(toggle);
  assert.ok(byId(hintId));
});

test("failed writes stay visible and retry without rolling back other settings", async () => {
  saved.followingTimeline = "off";
  await mount();
  const write = chrome.storage.local.set;
  chrome.storage.local.set = (values, cb) => {
    chrome.runtime.lastError = { message: "Storage unavailable" };
    cb();
    chrome.runtime.lastError = undefined;
  };
  await click(byId("stickyHeader"));
  assert.match(container.querySelector('[role="alert"]').textContent, /save/);
  chrome.storage.local.set = write;
  await click(byId("followingTimeline"));
  await click(container.querySelector('[role="alert"] button'));
  assert.deepEqual(writes, [{ followingTimeline: "on" }, { stickyHeader: "off" }]);
  assert.equal(container.querySelector('[role="alert"]'), null);
});
test("Done closes the toolbar popup and is absent from a full settings tab", async () => {
  chrome.tabs = { getCurrent: (callback) => callback({ id: 3 }) };
  await mount();
  assert.equal(container.querySelector(".done"), null);
  unmount();

  chrome.tabs.getCurrent = (callback) => callback(undefined);
  await mount();
  const close = window.close;
  let closed = false;
  window.close = () => {
    closed = true;
  };
  await click(container.querySelector(".done"));
  window.close = close;
  assert.equal(closed, true);
});

test("active-site selection uses supported hosts only and respects a later manual choice", async () => {
  let callback;
  chrome.tabs = { query(_options, cb) { callback = cb; } };
  await mount();
  act(() => callback([{url:"https://m.youtube.com/watch?v=example"}]));
  assert.ok(byId("youtubeEnabled"));
  assert.equal(byId("customCss"), null);
  await click(byId("site-facebook"));
  act(() => callback([{url:"https://x.com/home"}]));
  assert.ok(byId("facebookReels"));
  assert.equal(writes.length, 0);
  unmount();
  await mount();
  act(() => callback([{url:"https://facebook.com.example.org/"}]));
  assert.equal(byId("site-web").getAttribute("aria-current"), "true");
  assert.equal(byId("facebookReels"), null);
});

test("a content script can identify its site without granting tabs access", async () => {
  let reply;
  chrome.tabs = {
    query: (_, cb) => cb([{ id: 3 }]),
    sendMessage(id, message, cb) {
      assert.equal(id, 3);
      assert.equal(message, "minimal-web:site");
      reply = cb;
    },
  };
  await mount();
  act(() => reply("youtube"));
  assert.ok(byId("youtubeEnabled"));
  await click(byId("site-facebook"));
  act(() => reply("youtube"));
  assert.ok(byId("facebookReels"));
});

test("an explicit options link selects only a supported site and never changes settings", async () => {
  chrome.tabs = { query: (_, cb) => cb([{ url: "https://x.com/" }]) };
  window.history.replaceState(null, "", "?site=facebook");
  await mount();
  assert.ok(byId("facebookReels"));
  unmount();
  window.history.replaceState(null, "", "?site=constructor");
  await mount();
  assert.ok(byId("timelineWidth"));
  assert.equal(writes.length, 0);
});

test("desktop Web leaves network blocking to uBlock and allows cookie exclusions on any site", async () => {
  const messages = mockProtection();
  chrome.tabs = { query: (_, cb) => cb([{ url: "https://example.org" }]) };
  await mount();
  assert.equal(byId("site-web").getAttribute("aria-current"), "true");
  assert.equal(byId("builtInProtection").checked, false);
  assert.equal(byId("exclude-site"), null);
  assert.match(container.textContent, /uBlock/);
  assert.equal(byId("current-host").textContent, "example.org");
  assert.equal(byId("exclude-cookies").textContent, "Exclude");
  await click(byId("exclude-cookies"));
  assert.deepEqual(messages, [
    { type: "minimal-web:protection-status" },
    { type: "minimal-web:pause-site", scope: "cookies", host: "example.org", paused: true },
  ]);
  assert.equal(writes.length, 0);
  await click(byId("builtInProtection"));
  assert.equal(byId("exclude-cookies").textContent, "Include");
  assert.equal(byId("exclude-site").textContent, "Exclude");
  await click(byId("blockAds"));
  await click(byId("builtInProtection"));
  assert.equal(byId("update-filters"), null);
  assert.equal(byId("blockAds"), null);
  assert.equal(byId("exclude-cookies").textContent, "Include");
  assert.deepEqual(writes, [{ builtInProtection: "on" }, { blockAds: "off" }, { builtInProtection: "off" }]);
  unmount();
  await mount();
  assert.equal(byId("exclude-cookies").textContent, "Include");
  await click(byId("builtInProtection"));
  assert.equal(byId("blockAds").checked, false);
  assert.equal(byId("blockTrackers").checked, true);
});

test("mobile Web has two independent current-site exclusions and never sends the full URL", async (t) => {
  const original = api.defaultPreferences.builtInProtection;
  t.after(() => { api.defaultPreferences.builtInProtection = original; });
  api.defaultPreferences.builtInProtection = api.mobileProtection({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" }) ? "on" : "off";
  const messages = mockProtection();
  const host = "news.example.org";
  chrome.tabs = { query: (_, cb) => cb([{ url: "https://news.example.org/private?id=9#top" }]) };
  await mount();
  assert.equal(byId("site-web").getAttribute("aria-current"), "true");
  assert.equal(byId("builtInProtection").checked, true);
  assert.equal(byId("current-host").textContent, host);
  assert.deepEqual(messages, [{ type: "minimal-web:protection-status" }]);
  assert.match(container.textContent, /Block ads/);
  assert.match(container.textContent, /GitHub daily/);
  assert.match(container.textContent, /subdomains/);
  assert.equal(byId("pause-host").closest("details").open, false);
  assert.match(byId("exclude-site").getAttribute("aria-label"), /ads and trackers/);
  assert.match(byId("exclude-cookies").getAttribute("aria-label"), /cookie notices/);
  for (const paused of [true, false]) {
    await click(byId("exclude-site"));
    assert.deepEqual(messages.at(-1), { type: "minimal-web:pause-site", scope: "network", host, paused });
    assert.equal(byId("exclude-site").textContent, paused ? "Include" : "Exclude");
    assert.equal(byId("exclude-cookies").textContent, paused ? "Exclude" : "Include");
    await click(byId("exclude-cookies"));
    assert.deepEqual(messages.at(-1), { type: "minimal-web:pause-site", scope: "cookies", host, paused });
    assert.equal(byId("exclude-site").textContent, paused ? "Include" : "Exclude");
    assert.equal(byId("exclude-cookies").textContent, paused ? "Include" : "Exclude");
    assert.equal(container.querySelector(".protection li"), null);
  }
  assert.equal(writes.length, 0);
});

test("a content script can supply the exact hostname if Safari withholds the tab URL", async () => {
  const host = "www.example.org";
  const messages = mockProtection({ cookiePausedSites: [host] });
  chrome.tabs = {
    query: (_, cb) => cb([{ id: 8 }]),
    sendMessage(id, message, cb) {
      assert.equal(id, 8);
      assert.equal(message, "minimal-web:site");
      cb({ site: "web", host });
    },
  };
  await mount();
  assert.equal(byId("current-host").textContent, host);
  assert.equal(byId("exclude-cookies").textContent, "Include");
  await click(byId("exclude-cookies"));
  assert.deepEqual(messages.at(-1), { type: "minimal-web:pause-site", scope: "cookies", host, paused: false });
  assert.equal(writes.length, 0);
});

test("inherited exclusions require explicit parent changes for each scope", async () => {
  saved.builtInProtection = "on";
  const host = "example.org";
  const messages = mockProtection({ pausedSites: [host], cookiePausedSites: [host] });
  chrome.tabs = { query: (_, cb) => cb([{ url: "https://www.example.org/" }]) };
  await mount();
  assert.equal(byId("exclude-site"), null);
  assert.equal(byId("exclude-cookies"), null);
  assert.match(container.textContent, /Excluded by example.org/);
  await click(container.querySelector(".protection summary"));
  assert.equal(messages.length, 1);
  await click(container.querySelector('button[aria-label="Include example.org for ads and trackers"]'));
  assert.deepEqual(messages.at(-1), { type: "minimal-web:pause-site", scope: "network", host, paused: false });
  assert.equal(byId("exclude-site").textContent, "Exclude");
  assert.equal(byId("exclude-cookies"), null);
  await click(container.querySelector('button[aria-label="Include example.org for cookie notices"]'));
  assert.deepEqual(messages.at(-1), { type: "minimal-web:pause-site", scope: "cookies", host, paused: false });
  assert.equal(byId("exclude-cookies").textContent, "Exclude");
});

test("without a known host, independent manual exclusions work with built-in network blocking off", async () => {
  chrome.tabs = { query: (_, cb) => cb([{ id: 8 }]), sendMessage: (_, message, cb) => cb("web") };
  const messages = mockProtection({ pausedSites: ["example.org"] });
  await mount();
  assert.equal(byId("site-web").getAttribute("aria-current"), "true");
  assert.equal(byId("current-host"), null);
  assert.equal(byId("exclude-site"), null);
  assert.equal(byId("exclude-cookies"), null);
  const cookies = byId("pause-cookie-host");
  const network = byId("pause-host");
  assert.ok(cookies.closest("details").open);
  await change(network, "news.example.org");
  assert.ok(network.form.querySelector('button[type="submit"]').disabled);
  await change(cookies, "https://news.example.org/");
  const submit = cookies.form.querySelector('button[type="submit"]');
  await click(submit);
  assert.equal(cookies.getAttribute("aria-invalid"), "true");
  assert.equal(network.getAttribute("aria-invalid"), "false");
  await change(cookies, " News.Example.ORG ");
  await click(submit);
  assert.deepEqual(messages.at(-1), { type: "minimal-web:pause-site", scope: "cookies", host: "news.example.org", paused: true });
  await click(container.querySelector('button[aria-label="Include news.example.org for cookie notices"]'));
  assert.deepEqual(messages.at(-1), { type: "minimal-web:pause-site", scope: "cookies", host: "news.example.org", paused: false });
  assert.equal(network.value, "news.example.org");
  assert.equal(writes.length, 0);
});

test("Web accepts a manual domain without tab access, validates it and respects parent exceptions", async () => {
  saved.builtInProtection = "on";
  const messages = mockProtection({ pausedSites: ["example.org"] });
  chrome.tabs = {
    query: (_, callback) => callback([{ id: 11 }]),
    sendMessage(id, message, callback) {
      chrome.runtime.lastError = { message: "No content script on this page" };
      callback();
      chrome.runtime.lastError = undefined;
    },
  };
  await mount();
  assert.equal(byId("exclude-site"), null);
  assert.ok(byId("pause-host").closest("details").open);
  const input = byId("pause-host");
  const pause = container.querySelector('button[type="submit"]');
  assert.equal(input.value, "");
  for (const bad of ["https://example.org/some/path", "bad host.org", "example.org?token", "org", "*.test.org"]) {
    await change(input, bad);
    await click(pause);
    assert.equal(input.getAttribute("aria-invalid"), "true");
    assert.match(byId(input.getAttribute("aria-describedby")).textContent, /domain/);
  }
  await change(input, "sub.example.org");
  assert.equal(input.getAttribute("aria-invalid"), "false");
  assert.equal(pause.disabled, true);
  assert.equal(messages.length, 1);
  await change(input, " OtherExample.ORG ");
  await click(pause);
  assert.deepEqual(messages.at(-1), { type: "minimal-web:pause-site", scope: "network", host: "otherexample.org", paused: true });
  assert.equal(container.querySelectorAll('[aria-label="Excluded sites for ads and trackers"] li').length, 2);
});

test("Web preserves manual selection and typing when the active tab arrives late", async () => {
  saved.builtInProtection = "on";
  let reportTab;
  chrome.tabs = { query: (_, callback) => { reportTab = callback; } };
  mockProtection();
  await mount();
  await click(byId("site-web"));
  await change(byId("pause-host"), "example.org");
  act(() => reportTab([{ url: "https://www.youtube.com/watch" }]));
  assert.equal(byId("pause-host").value, "example.org");
  assert.equal(byId("youtubeEnabled"), null);
});

test("Web switches save independently and the global pause keeps their values", async () => {
  saved.builtInProtection = "on";
  const messages = mockProtection();
  window.history.replaceState(null, "", "?site=web");
  chrome.tabs = { query: (_, callback) => callback([{ url: "https://x.com/" }]) };
  await mount();
  assert.equal(byId("current-host").textContent, "x.com");
  for (const key of ["blockAds", "blockTrackers", "autoUpdateFilters"]) {
    assert.equal(byId(key).checked, true);
    await click(byId(key));
    assert.deepEqual(writes.at(-1), { [key]: "off" });
  }
  await click(byId("blockTrackers"));
  await click(byId("extensionStatus"));
  assert.match(container.textContent, /Blocking is paused/);
  assert.equal(byId("blockTrackers").checked, true);
  await click(byId("extensionStatus"));
  await click(byId("site-youtube"));
  await click(byId("site-web"));
  assert.equal(byId("blockAds").checked, false);
  assert.equal(byId("blockTrackers").checked, true);
  assert.equal(byId("autoUpdateFilters").checked, false);
  assert.match(container.textContent, /No successful checks/);
  await click(byId("update-filters"));
  assert.deepEqual(messages.at(-1), { type: "minimal-web:update-filters" });
  assert.match(container.textContent, /Last checked/);
  assert.equal(saved.autoUpdateFilters, "off");
});

test("failed status and failed updates are visible and retryable", async () => {
  saved.builtInProtection = "on";
  window.history.replaceState(null, "", "?site=web");
  chrome.runtime.sendMessage = (_, reply) => {
    chrome.runtime.lastError = { message: "Not running" };
    reply();
    chrome.runtime.lastError = undefined;
  };
  await mount();
  assert.match(container.querySelector('[role="alert"]').textContent, /reach web protection/);
  assert.equal(byId("blockAds"), null);
  mockProtection({ available: false, error: "Unsupported browser." });
  await click(container.querySelector(".protection button"));
  assert.match(container.querySelector('[role="alert"]').textContent, /Unsupported browser/);
  mockProtection();
  await click(container.querySelector(".protection button"));
  let finish;
  chrome.runtime.sendMessage = (_, reply) => { finish = reply; };
  await click(byId("update-filters"));
  assert.equal(byId("update-filters").disabled, true);
  assert.match(byId("update-filters").textContent, /Checking/);
  act(() => finish({ available: true, pausedSites: [], ads: 20000, trackers: 20000, error: "Update failed." }));
  assert.match(container.querySelector('[role="alert"]').textContent, /Update failed/);
  assert.match(container.textContent, /No successful checks/);
  mockProtection();
  await click(byId("update-filters"));
  assert.equal(container.querySelector('[role="alert"]'), null);
  assert.match(container.textContent, /Last checked/);
});

test("an ongoing filter check refreshes once finished and stops polling", async (t) => {
  saved.builtInProtection = "on";
  t.mock.timers.enable({ apis: ["setTimeout"] });
  chrome.tabs = { query: (_, callback) => callback([{ url: "chrome://settings/" }]) };
  mockProtection({ updating: true });
  await mount();
  assert.equal(byId("pause-host").value, "");
  assert.equal(byId("update-filters").disabled, true);
  const messages = mockProtection({ checkedAt: Date.now() });
  await act(async () => { t.mock.timers.tick(1000); });
  assert.equal(byId("update-filters").disabled, false);
  assert.match(container.textContent, /Last checked/);
  await act(async () => { t.mock.timers.tick(5000); });
  assert.deepEqual(messages, [{ type: "minimal-web:protection-status" }]);
});

test("turning off the built-in blocker stops polling even while an update is in progress", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const messages = mockProtection({ updating: true });
  window.history.replaceState(null, "", "?site=web");
  await mount();
  await click(byId("builtInProtection"));
  assert.equal(byId("update-filters").disabled, true);
  await click(byId("builtInProtection"));
  await act(async () => { t.mock.timers.tick(5000); });
  assert.equal(byId("update-filters"), null);
  assert.deepEqual(messages, [{ type: "minimal-web:protection-status" }]);
});

const fixedLayout = ["youtubeSubscriptions", "youtubeShorts", "youtubeSubscriptionBar", "youtubeSidebar", "youtubeHeader", "youtubeRecommendations", "youtubeAdCards"];

test("YouTube has fixed layout, default sponsor skipping, and independent desktop preferences", async () => {
  for (const key of fixedLayout) saved[key] = "off";
  await mount();
  await click(byId("site-youtube"));
  for (const key of fixedLayout) {
    assert.equal(byId(key), null);
    assert.ok(!Object.hasOwn(api.defaultPreferences, key));
  }
  assert.ok(byId("youtubeSponsorBlock").checked);
  assert.equal(byId("youtubeSpeed").value, "default");
  assert.equal(byId("youtubeSpeed").options[byId("youtubeSpeed").length - 1].value, "4");
  assert.deepEqual(writes, []);
  await change(byId("youtubeSpeed"), "2.5");
  await click(byId("youtubeSponsorBlock"));
  await change(byId("youtubeThumbnails"), "original");
  unmount();
  await mount();
  await click(byId("site-youtube"));
  assert.equal(byId("youtubeSponsorBlock").checked, false);
  assert.equal(byId("youtubeThumbnails").value, "original");
  assert.equal(byId("youtubeSpeed").value, "2.5");
  await click(byId("youtubeSponsorBlock"));
  assert.equal(saved.youtubeSponsorBlock, "on");
});

function useMobileNavigator(t) {
  const original = Object.getOwnPropertyDescriptor(global, "navigator");
  t.after(() => {
    if (original) Object.defineProperty(global, "navigator", original);
    else delete global.navigator;
  });
  return (nav) => Object.defineProperty(global, "navigator", { configurable: true, value: nav });
}

const mobileDevices = [{ userAgent: "iPhone" }, { userAgent: "Android" }, { platform: "MacIntel", maxTouchPoints: 5 }];

test("mobile X offers only its site switch and preserves all desktop preferences", async t => {
  const setNavigator = useMobileNavigator(t);
  Object.assign(saved, { timelineWidth: 850, hidePinnedTabs: "on", customCss: "body {}" });
  for (const nav of mobileDevices) {
    setNavigator(nav);
    await mount();
    assert.equal(container.querySelector('[role="tablist"], [role="tab"], [role="tabpanel"]'), null);
    const main = container.querySelector("main");
    assert.equal(main.textContent, "Enable on X");
    assert.deepEqual([...main.querySelectorAll("input, select, button, textarea")].map(node => node.id), ["xEnabled"]);
    assert.equal(byId("xEnabled").checked, true);
    assert.ok(byId("extensionStatus").checked);
    await click(byId("xEnabled"));
    await click(byId("site-facebook"));
    assert.ok(byId("facebookReels"));
    await click(byId("site-web"));
    assert.ok(byId("builtInProtection"));
    await click(byId("site-x"));
    assert.equal(byId("xEnabled").checked, false);
    assert.equal(byId("tab-0"), null);
    await click(byId("xEnabled"));
    unmount();
  }
  assert.deepEqual(writes, mobileDevices.flatMap(() => [{ xEnabled: "off" }, { xEnabled: "on" }]));
  assert.deepEqual(saved, { timelineWidth: 850, hidePinnedTabs: "on", customCss: "body {}", xEnabled: "on" });
});

test("mobile shows only the YouTube switch, sponsor skipping, thumbnails and titles even with a saved speed", async t => {
  const setNavigator = useMobileNavigator(t);
  for (const nav of mobileDevices) {
    setNavigator(nav);
    saved.youtubeSpeed = "2";
    await mount();
    await click(byId("site-youtube"));
    assert.deepEqual([...container.querySelectorAll("main input, main select, main button")].map(node => node.id),
      ["youtubeEnabled", "youtubeSponsorBlock", "youtubeThumbnails", "youtubeTitles"]);
    assert.equal(byId("youtubeSponsorBlock").checked, true);
    assert.equal(byId("youtubeThumbnails").value, "hidden");
    assert.equal(byId("youtubeTitles").value, "original");
    assert.equal(container.querySelector("main p:not([hidden])"), null);
    assert.deepEqual(writes, []);
    unmount();
  }
});

test("declining Firefox data permission leaves SponsorBlock off", async t => {
  global.browser = { runtime: { getURL: () => "moz-extension://test/" }, permissions: { request: async () => false } };
  t.after(() => delete global.browser);
  await mount();
  await click(byId("site-youtube"));
  assert.equal(byId("youtubeSponsorBlock").checked, false);
  await click(byId("youtubeSponsorBlock"));
  assert.equal(byId("youtubeSponsorBlock").checked, false);
  assert.equal(saved.youtubeSponsorBlock, undefined);
  assert.match(container.textContent, /Firefox permission/);
});
