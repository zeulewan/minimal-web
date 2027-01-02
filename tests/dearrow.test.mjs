import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { JSDOM } from "jsdom";
import applyTitles, { cleanTitle, videoId } from "../content-scripts/src/sites/dearrow.js";

const source = readFileSync(new URL("../background/dearrow.js", import.meta.url), "utf8");
const read = file => JSON.parse(readFileSync(new URL("../" + file, import.meta.url), "utf8"));
const [[first, title1], [second, title2]] = Object.entries(read("data/dearrow/00.json"));
const missing = "A0000000000";
const message = ids => ({ type: "minimal-web:dearrow", ids });

// Run the shipped event page/service worker with packaged files as its only
// source of data. Invalid or remote requests are recorded, never fetched.
function worker({ load = read, namespace = "chrome" } = {}) {
  let receive;
  const files = [], warnings = [];
  const runtime = {
    id: "test-extension",
    getURL: file => "extension://local/" + file,
    onMessage: { addListener: callback => { receive = callback; } },
  };
  runInNewContext(source, {
    [namespace]: { runtime },
    console: { warn: text => warnings.push(text) },
    async fetch(url) {
      files.push(url);
      if (!/^extension:\/\/local\/data\/dearrow\/[0-6]\d\.json$/.test(url)) throw Error("Not packaged");
      return { ok: true, json: () => load(url.slice("extension://local/".length)) };
    },
  });
  const send = request => new Promise(resolve => {
    assert.equal(receive(request, { id: runtime.id }, titles => resolve({ ...titles })), true);
  });
  return { receive, send, files, warnings };
}

function page(t, html, url = "https://www.youtube.com/") {
  const { window } = new JSDOM(html, { url });
  const doc = window.document;
  // The observer coalesces changes on a timer. Drain it deterministically,
  // including async runtime messages, without real sleeps or network access.
  const timers = new Set();
  window.setTimeout = fn => { timers.add(fn); return fn; };
  window.clearTimeout = fn => timers.delete(fn);
  async function flush() {
    for (let i = 0; i < 10; i++) {
      await new Promise(resolve => setImmediate(resolve));
      if (!timers.size) return;
      const callbacks = [...timers];
      timers.clear();
      callbacks.forEach(fn => fn());
    }
    assert.fail("Title edits triggered a mutation loop");
  }
  let stop;
  const apply = (youtubeTitles, overrides = {}) => {
    stop?.();
    stop = applyTitles({ youtubeTitles, ...overrides }, doc);
    return stop;
  };
  t.after(() => {
    stop?.();
    window.close();
    delete globalThis.chrome;
    delete globalThis.browser;
  });
  return { doc, window, apply, flush, timers };
}

test("all offline partitions match their IDs and can be read through the real message handler", async () => {
  const expected = {};
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  for (let i = 0; i < alphabet.length; i++) {
    const bucket = read("data/dearrow/" + String(i).padStart(2, "0") + ".json");
    for (const [id, title] of Object.entries(bucket)) {
      assert.equal(id[0], alphabet[i]);
      assert.match(id, /^[\w-]{11}$/);
      assert.ok(typeof title === "string" && title.trim() && title.length <= 500);
    }
    const sample = Object.keys(bucket)[0];
    if (sample) expected[sample] = bucket[sample];
  }
  const { send, files, warnings } = worker();
  assert.equal(files.length, 0);
  assert.deepEqual(await send(message(Object.keys(expected))), expected);
  assert.equal(files.length, Object.keys(expected).length);
  assert.deepEqual(warnings, []);
});

test("the background ignores unrelated senders, invalid IDs and oversized batches", () => {
  const { receive, files } = worker();
  for (const ids of [[], [first, 42], [null], [first + "a"], ["../00.json"], first, Array(65).fill(first)]) {
    assert.equal(receive(message(ids), {}, assert.fail), undefined);
  }
  assert.equal(receive({ type: "other", ids: [first] }, {}, assert.fail), undefined);
  assert.equal(receive(message([first]), { id: "different" }, assert.fail), undefined);
  assert.deepEqual(files, []);
});

test("concurrent tabs share a single bucket read and unknown IDs stay unchanged", async () => {
  const { send, files } = worker({ namespace: "browser" });
  const results = await Promise.all([send(message([first, second, first, missing])), send(message([first]))]);
  assert.deepEqual(results, [{ [first]: title1, [second]: title2 }, { [first]: title1 }]);
  assert.deepEqual(files, ["extension://local/data/dearrow/00.json"]);
});

test("unavailable or invalid data fails locally and a later request can recover", async () => {
  let count = 0;
  const { send, warnings } = worker({ load: file => {
    count++;
    if (count === 1) throw Error("Missing");
    if (count === 2) return [];
    return read(file);
  } });
  assert.deepEqual(await send(message([first])), {});
  assert.deepEqual(await send(message([first])), {});
  assert.deepEqual(await send(message([first])), { [first]: title1 });
  assert.equal(warnings.length, 1);
});

test("video IDs only come from supported HTTPS YouTube video links", () => {
  const location = new URL("https://m.youtube.com/");
  for (const href of ["/watch?list=L&v=" + first, "/live/" + first + "?t=60", "https://youtube.com/shorts/" + first + "/"]) {
    assert.equal(videoId(href, location), first);
  }
  for (const href of ["", "http://youtube.com/watch?v=" + first, "https://example.com/watch?v=" + first,
    "/watch?v=1234", "/watch?v=" + first + "!", "/playlist?v=" + first, "/live/" + first + "/extra"]) {
    assert.equal(videoId(href, location), null);
  }
});

test("disabled, original, and unsupported modes do not observe the document or request titles", t => {
  const { window, apply } = page(t, '<a id="video-title" href="/watch?v=' + first + '">LOUD!!!</a>');
  globalThis.chrome = { runtime: { sendMessage: assert.fail } };
  window.MutationObserver = class { constructor() { assert.fail("Observer should be inactive"); } };
  for (const mode of [undefined, "original", "other"]) apply(mode);
  apply("dearrow", { extensionStatus: "off" });
  apply("clean", { youtubeEnabled: "off" });
  applyTitles({ youtubeTitles: "dearrow" }, { defaultView: { location: { hostname: "x.com" } } })();
});

test("clean mode keeps mixed case, common acronyms, numbers and non-Latin letters", () => {
  assert.equal(cleanTitle("HOW NASA AND THE GPU WORK?!?!"), "How NASA and the GPU work?");
  assert.equal(cleanTitle("iPhone 16 Pro • 日本語 4K!!!"), "iPhone 16 Pro • 日本語 4K!");
  assert.equal(cleanTitle("DIY: OLED and CPU myths"), "DIY: OLED and CPU myths");
});

test("clean mode preserves links, highlights, controls and accessibility details, and reverts exactly", t => {
  const { doc, apply } = page(t, `
    <a id="video-title-link" href="/watch?v=${first}" aria-label="HOW DOES IT WORK?! by Example">
      <span id="video-title" title="HOW DOES IT WORK?!"><b>HOW</b> <i>DOES IT WORK?!</i></span>
      <span>5:00</span><button>MORE!!!</button></a>
    <div contenteditable><a id="video-title" href="/watch?v=${first}">DRAFT!!!</a></div>
    <a id="video-title" href="https://example.org/watch?v=${first}">FOREIGN!!!</a>`);
  const before = doc.body.innerHTML;
  const title = doc.querySelector("#video-title");
  const highlight = title.firstChild;
  const stop = apply("clean");
  assert.equal(title.textContent, "How does it work?");
  assert.equal(title.title, "How does it work?");
  assert.equal(title.parentElement.getAttribute("aria-label"), "How does it work? by Example");
  assert.equal(title.nextElementSibling.textContent, "5:00");
  assert.equal(doc.querySelector("button").textContent, "MORE!!!");
  assert.equal(doc.querySelector("[contenteditable]").textContent, "DRAFT!!!");
  assert.equal(doc.querySelector("a:last-child[href^=https]").textContent, "FOREIGN!!!");
  stop();
  assert.equal(title.firstChild, highlight);
  assert.equal(doc.body.innerHTML, before);
});

test("DeArrow replaces desktop and mobile titles from local files only, deduplicates and restores", async t => {
  const { doc, apply, flush } = page(t, `
    <a class="ytLockupMetadataViewModelTitle" href="/watch?v=${first}">One</a>
    <h3 class="yt-lockup-metadata-view-model__title"><a href="/live/${second}">Two</a></h3>
    <ytm-video-with-context-renderer>
      <a href="/watch?v=${first}"></a><h3 class="media-item-headline">One</h3>
    </ytm-video-with-context-renderer>
    <a id="video-title" href="/watch?v=${missing}">UNCHANGED!!!</a>`);
  const before = doc.body.innerHTML;
  const { send, files } = worker();
  const requests = [];
  globalThis.chrome = { runtime: { sendMessage(request, respond) { requests.push(request); send(request).then(respond); } } };
  const stop = apply("dearrow");
  await flush();
  assert.equal(doc.querySelector("a").textContent, title1);
  assert.equal(doc.querySelector("h3 a").textContent, title2);
  assert.equal(doc.querySelector(".media-item-headline").textContent, title1);
  assert.equal(doc.querySelector("#video-title").textContent, "UNCHANGED!!!");
  assert.deepEqual(requests, [message([first, second, missing])]);
  assert.deepEqual(files, ["extension://local/data/dearrow/00.json"]);
  stop();
  assert.equal(doc.body.innerHTML, before);
});

test("recycled links, late captions, and removal restore only the edits we own", async t => {
  const { doc, apply, flush } = page(t, `
    <ytm-compact-video-renderer><h4 class="compact-media-item-headline">One</h4></ytm-compact-video-renderer>`,
    "https://m.youtube.com/");
  globalThis.browser = { runtime: { sendMessage: worker({ namespace: "browser" }).send } };
  const node = doc.querySelector("h4");
  const stop = apply("dearrow");
  const link = doc.createElement("a");
  link.href = "/watch?v=" + first;
  node.before(link);
  await flush();
  assert.equal(node.textContent, title1);
  link.href = "/watch?v=" + second;
  node.firstChild.data = "Two";
  node.title = "Two";
  await flush();
  assert.equal(node.textContent, title2);
  assert.equal(node.title, title2);
  node.append(" extended");
  await flush();
  assert.equal(node.textContent, title2);
  link.href = "/watch?v=" + missing;
  await flush();
  assert.equal(node.textContent, "Two extended");
  link.href = "/watch?v=" + first;
  await flush();
  assert.equal(node.textContent, title1);
  node.remove();
  await flush();
  assert.equal(node.textContent, "Two extended");
  node.textContent = "New text";
  stop();
  assert.equal(node.textContent, "New text");
});

test("watch headings track SPA navigation and wait for the current video ID", async t => {
  const { doc, window, apply, flush } = page(t, `
    <ytd-watch-flexy video-id="${first}"><ytd-watch-metadata><h1>One</h1></ytd-watch-metadata></ytd-watch-flexy>`,
    "https://www.youtube.com/watch?v=" + first);
  globalThis.browser = { runtime: { sendMessage: worker().send } };
  const title = doc.querySelector("h1");
  const stop = apply("dearrow");
  await flush();
  assert.equal(title.textContent, title1);
  window.history.pushState(null, "", "/watch?v=" + second);
  doc.body.append(doc.createElement("aside"));
  await flush();
  assert.equal(title.textContent, "One");
  title.textContent = "Two";
  doc.querySelector("ytd-watch-flexy").setAttribute("video-id", second);
  await flush();
  assert.equal(title.textContent, title2);
  window.history.pushState(null, "", "/feed/subscriptions");
  doc.dispatchEvent(new window.Event("yt-navigate-finish"));
  await flush();
  assert.equal(title.textContent, "Two");
  stop();
});

test("delayed replies cannot replace recycled cards or overwrite the next mode", async t => {
  const { doc, apply, flush, timers } = page(t, '<a id="video-title" href="/watch?v=' + first + '">One</a>');
  const replies = [];
  globalThis.chrome = { runtime: { sendMessage(request, reply) { replies.push(reply); } } };
  const node = doc.querySelector("a");
  apply("dearrow");
  node.href = "/watch?v=" + second;
  node.textContent = "SECOND VIDEO!!!";
  replies.shift()({ [first]: title1 });
  await flush();
  assert.equal(node.textContent, "SECOND VIDEO!!!");
  apply("clean");
  replies.shift()({ [second]: title2 });
  await flush();
  assert.equal(node.textContent, "Second video!");
  node.firstChild.data = "Fresh edit";
  apply("original");
  assert.equal(node.textContent, "Fresh edit");
  assert.equal(timers.size, 0);
});

test("large feeds request 64 IDs at a time and do not repeat misses on unrelated changes", async t => {
  const ids = Object.keys(read("data/dearrow/00.json")).slice(0, 65);
  const { doc, apply, flush, timers } = page(t, ids.map(id => `<a id="video-title" href="/watch?v=${id}">Text</a>`).join(""));
  const requests = [];
  globalThis.browser = { runtime: { sendMessage: async request => { requests.push(request.ids); return {}; } } };
  apply("dearrow");
  await flush();
  assert.deepEqual(requests, [ids.slice(0, 64), ids.slice(64)]);
  doc.body.append(doc.createElement("video"));
  await Promise.resolve();
  assert.equal(timers.size, 0);
  doc.querySelector("a").textContent = "Fresh title";
  await flush();
  assert.equal(requests.length, 2);
});

test("a failed runtime message preserves the original without disabling future videos", async t => {
  const { doc, apply, flush } = page(t, '<a id="video-title" href="/watch?v=' + first + '">One</a>');
  const warn = t.mock.method(console, "warn", () => {});
  const requests = [];
  const { send } = worker();
  globalThis.chrome = { runtime: {
    sendMessage(request, respond) {
      requests.push(request.ids);
      if (requests.length === 1) {
        this.lastError = { message: "Context closed" };
        respond();
        delete this.lastError;
      } else {
        send(request).then(respond);
      }
    },
  } };
  apply("dearrow");
  await flush();
  const node = doc.querySelector("a");
  assert.equal(node.textContent, "One");
  assert.equal(warn.mock.callCount(), 1);
  node.href = "/watch?v=" + second;
  node.textContent = "Two";
  await flush();
  assert.equal(node.textContent, title2);
  assert.deepEqual(requests, [[first], [second]]);
});

test("new mobile watch headings update even when labels are added after the title", async t => {
  const { doc, apply, flush } = page(t, "<main></main>", "https://m.youtube.com/watch?v=" + first);
  globalThis.browser = { runtime: { sendMessage: worker().send } };
  const stop = apply("dearrow");
  doc.querySelector("main").innerHTML = `<ytm-slim-video-metadata-section-renderer>
    <h2><span class="slim-video-information-title">One</span></h2>
  </ytm-slim-video-metadata-section-renderer>`;
  const node = doc.querySelector("span");
  await flush();
  assert.equal(node.textContent, title1);
  node.setAttribute("aria-label", "One by channel");
  await flush();
  assert.equal(node.getAttribute("aria-label"), title1 + " by channel");
  stop();
  assert.equal(node.textContent, "One");
  assert.equal(node.getAttribute("aria-label"), "One by channel");
});
