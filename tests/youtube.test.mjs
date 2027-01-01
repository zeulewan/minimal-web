import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import applyYouTube from "../content-scripts/src/sites/youtube.js";

const settings = { youtubeSubscriptions: "on", youtubeRecommendations: "on", youtubeShorts: "on" };

function page(t, path, markup, mobile = false) {
  const dom = new JSDOM(markup, { url: "https://" + (mobile ? "m" : "www") + ".youtube.com" + path });
  const { window } = dom;
  const doc = window.document;
  const redirected = [];
  const location = { replace: path => redirected.push(path) };
  for (const key of ["origin", "hostname", "href", "pathname", "search", "hash"]) {
    Object.defineProperty(location, key, { get: () => window.location[key] });
  }
  // Observe navigation requests without loading an external site in jsdom.
  const view = new Proxy(window, { get(target, key) { return key === "location" ? location : target[key]; } });
  const owner = new Proxy(doc, { get(target, key) { return key === "defaultView" ? view : target[key]; } });
  let cleanup;
  const apply = (overrides = {}) => {
    cleanup = applyYouTube({ ...settings, ...overrides }, owner);
    return cleanup;
  };
  const navigate = (path) => {
    window.history.pushState(null, "", path);
    doc.dispatchEvent(new window.Event("yt-navigate-finish"));
  };
  const hidden = (id) => window.getComputedStyle(doc.getElementById(id)).display === "none";
  t.after(() => {
    cleanup?.();
    window.close();
  });
  return { doc, apply, navigate, hidden, redirected, window };
}

test("YouTube Home opens Subscriptions on mobile", t => {
  const { apply, redirected } = page(t, "/", '<a href="/feed/subscriptions"></a>', true);
  apply();
  assert.deepEqual(redirected, ["/feed/subscriptions"]);
});

test("YouTube navigation requires an enabled same-origin link and guards against loops", async t => {
  const { doc, apply, navigate, redirected } = page(t, "/", `
    <a href="https://elsewhere.invalid/feed/subscriptions"></a>
    <a aria-disabled="true" href="/feed/subscriptions"></a>
  `);
  const stop = apply();
  assert.deepEqual(redirected, []);
  doc.body.insertAdjacentHTML("beforeend", '<a href="/feed/subscriptions">Abonnements</a>');
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.deepEqual(redirected, ["/feed/subscriptions"]);
  navigate("/feed/subscriptions");
  navigate("/");
  stop();
  apply();
  assert.deepEqual(redirected, ["/feed/subscriptions"]);
});

test("YouTube ignores explicit routes and signed-out sessions", t => {
  const { doc, apply, navigate, redirected } = page(t, "/results?search_query=food", '<a href="/feed/subscriptions"></a>', true);
  const stop = apply();
  for (const path of ["/feed/subscriptions", "/watch?v=0", "/shorts/1", "/playlist?list=0", "/?persist_app=1", "/#search", "/@channel"]) navigate(path);
  doc.body.insertAdjacentHTML("beforeend", '<ytm-mobile-topbar-renderer><a href="https://accounts.google.com/ServiceLogin"></a></ytm-mobile-topbar-renderer>');
  navigate("/");
  assert.deepEqual(redirected, []);
  stop();
  doc.querySelector("ytm-mobile-topbar-renderer").remove();
  apply({ youtubeSubscriptions: "off" });
  assert.deepEqual(redirected, []);
});

test("YouTube hides only Home recommendation grids and restores them when disabled or navigating", t => {
  const { doc, apply, navigate, hidden } = page(t, "/", `
    <input id="search">
    <ytd-browse page-subtype="home"><ytd-rich-grid-renderer id="home"></ytd-rich-grid-renderer></ytd-browse>
    <ytd-browse page-subtype="subscriptions"><ytd-rich-grid-renderer id="subscriptions"></ytd-rich-grid-renderer></ytd-browse>
    <ytm-browse><ytm-rich-grid-renderer id="mobile"></ytm-rich-grid-renderer></ytm-browse>
  `);
  const stop = apply();
  assert.ok(hidden("home") && hidden("mobile"));
  assert.ok(!hidden("search") && !hidden("subscriptions"));
  navigate("/feed/subscriptions");
  assert.ok(!hidden("home") && !hidden("mobile"));
  navigate("/");
  assert.ok(hidden("home"));
  stop();
  assert.ok(!hidden("home"));
  assert.equal(doc.querySelector("style#minimal-web-youtube"), null);
  apply({ youtubeRecommendations: "off" });
  assert.ok(!hidden("mobile"));
});

test("YouTube leaves the player, playlists and playback controls visible while hiding recommendations", t => {
  const { apply, hidden } = page(t, "/watch?v=2&list=3", `
    <ytd-watch-flexy>
      <div class="html5-video-player">
        <video id="video"></video><button class="ytp-autonav-toggle-button" id="autoplay"></button>
        <div class="ytp-modern-videowall-still" id="end"></div>
      </div>
      <aside id="secondary"><div id="related"></div><ytd-playlist-panel-renderer id="queue"></ytd-playlist-panel-renderer></aside>
    </ytd-watch-flexy>
    <ytm-watch>
      <ytm-playlist-panel-renderer><ytm-compact-video-renderer id="playlist"></ytm-compact-video-renderer></ytm-playlist-panel-renderer>
      <ytm-video-with-context-renderer id="suggested"></ytm-video-with-context-renderer>
    </ytm-watch>
  `);
  apply();
  for (const id of ["end", "related", "suggested"]) assert.ok(hidden(id), id);
  for (const id of ["secondary", "queue", "video", "autoplay", "playlist"]) assert.ok(!hidden(id), id);
});

test("YouTube filters Shorts on search and subscription pages, preserving standard video links and direct Shorts", t => {
  const { doc, apply, navigate, hidden } = page(t, "/results?search_query=dogs", `
    <ytd-video-renderer id="regular"><a href="/watch?v=123"></a></ytd-video-renderer>
    <ytd-video-renderer id="short"><a href="/shorts/123"></a></ytd-video-renderer>
    <ytm-reel-shelf-renderer id="shelf"></ytm-reel-shelf-renderer>
    <ytd-mini-guide-entry-renderer id="desktop"><a href="/shorts/"></a></ytd-mini-guide-entry-renderer>
    <ytd-guide-entry-renderer id="expanded"><a id="endpoint" role="link" title="Shorts"></a></ytd-guide-entry-renderer>
    <ytd-guide-entry-renderer id="keep"><a role="link" title="Subscriptions"></a></ytd-guide-entry-renderer>
    <a id="compact" href="/shorts/"></a>
    <ytm-pivot-bar-item-renderer id="nav"><a href="/shorts"></a></ytm-pivot-bar-item-renderer>
  `, true);
  const stop = apply();
  assert.ok(hidden("expanded") && !hidden("keep"));
  assert.ok(hidden("desktop") && hidden("compact"));
  assert.ok(hidden("short") && hidden("shelf") && hidden("nav"));
  assert.ok(!hidden("regular"));
  navigate("/feed/subscriptions");
  doc.body.insertAdjacentHTML("beforeend", '<ytd-rich-item-renderer id="late"><a href="/shorts/1"></a></ytd-rich-item-renderer>');
  assert.ok(hidden("late"));
  navigate("/shorts/123");
  assert.ok(!hidden("short") && !hidden("shelf"));
  navigate("/results?search_query=cats");
  stop();
  apply({ youtubeShorts: "off" });
  assert.ok(!hidden("short") && !hidden("nav"));
});

test("YouTube teardown cancels pending redirects and ignores later navigation", async t => {
  const { doc, apply, redirected, navigate } = page(t, "/", "");
  const stop = apply();
  doc.body.insertAdjacentHTML("beforeend", '<a href="/feed/subscriptions"></a>');
  await Promise.resolve();
  stop();
  navigate("/watch?v=2");
  navigate("/");
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.deepEqual(redirected, []);
  assert.equal(doc.querySelector("#minimal-web-youtube"), null);
});

test("YouTube catches mobile route changes without a desktop event and leaves other hosts alone", async t => {
  const { window, doc, hidden, apply } = page(t, "/watch?v=123", '<ytm-browse><ytm-rich-grid-renderer id="home"></ytm-rich-grid-renderer></ytm-browse>', true);
  const stop = apply();
  window.history.pushState(null, "", "/");
  doc.body.appendChild(doc.createElement("div"));
  await Promise.resolve();
  assert.ok(hidden("home"));
  window.history.pushState(null, "", "/feed/subscriptions");
  window.dispatchEvent(new window.Event("popstate"));
  assert.ok(!hidden("home"));
  stop();
  apply({ youtubeEnabled: "off" });
  assert.equal(doc.querySelector("style"), null);
  const other = new JSDOM("<ytd-reel-shelf-renderer></ytd-reel-shelf-renderer>", { url: "https://youtube.com.invalid/" });
  const stopOther = applyYouTube(settings, other.window.document);
  assert.equal(other.window.document.querySelector("style"), null);
  stopOther();
  other.window.close();
});

test("YouTube leaves active search, account dialogs and blocked session storage alone", t => {
  const { window, doc, apply, redirected } = page(t, "/", '<input type="search" value="food"><a href="/feed/subscriptions"></a>');
  apply()();
  doc.querySelector("input").remove();
  doc.body.insertAdjacentHTML("beforeend", '<dialog open></dialog>');
  apply()();
  doc.querySelector("dialog").remove();
  Object.defineProperty(window, "sessionStorage", { get() { throw new Error("blocked"); } });
  apply();
  assert.deepEqual(redirected, []);
});
