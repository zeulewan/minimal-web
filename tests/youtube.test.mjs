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

const videoEditsOnly = { youtubeSubscriptions: "off", youtubeRecommendations: "off", youtubeShorts: "off" };

test("thumbnail and title edits work independently of feed filters and undo on refresh", t => {
  const { window, doc, apply, hidden } = page(t, "/feed/subscriptions", `
    <ytd-thumbnail>
      <a href="/watch?v=abcdefghijk"><img id="art" src="poster.jpg"></a>
      <button id="queue">Add to queue</button>
    </ytd-thumbnail>
    <a id="video-title" href="/watch?v=abcdefghijk">GREAT VIDEO!!!</a>
    <yt-lockup-view-model><a class="ytLockupViewModelContentImage"><img id="modern"></a></yt-lockup-view-model>
    <img id="avatar" src="https://yt3.ggpht.com/avatar">
    <div class="html5-video-player"><video id="player"></video></div>
    <ytm-reel-shelf-renderer id="shorts"></ytm-reel-shelf-renderer>
  `);
  const title = doc.getElementById("video-title");
  const filter = id => window.getComputedStyle(doc.getElementById(id)).filter;
  const stop = apply({ ...videoEditsOnly, youtubeThumbnails: "hidden", youtubeTitles: "clean" });
  assert.equal(title.textContent, "Great video!");
  assert.ok(hidden("art") && hidden("modern"));
  for (const id of ["video-title", "avatar", "player", "queue", "shorts"]) assert.ok(!hidden(id), id);
  stop();
  assert.equal(title.textContent, "GREAT VIDEO!!!");
  assert.ok(!hidden("art") && !hidden("modern"));
  const revert = apply({ ...videoEditsOnly, youtubeThumbnails: "grayscale" });
  doc.body.insertAdjacentHTML("beforeend", '<img class="video-thumbnail-img" id="mobile">');
  for (const id of ["art", "modern", "mobile"]) assert.equal(filter(id), "grayscale(1)", id);
  for (const id of ["avatar", "player", "queue"]) assert.equal(filter(id), "", id);
  revert();
  assert.equal(filter("art"), "");
  apply({ youtubeThumbnails: "hidden", youtubeTitles: "clean", youtubeEnabled: "off" });
  assert.equal(title.textContent, "GREAT VIDEO!!!");
  assert.ok(!hidden("art"));
});

test("random stills track reused links, support mobile cards and restore on failure", async t => {
  const { apply, window, doc } = page(t, "/results?search_query=abc", `
    <a href="/watch?v=abcdefghijk" id="thumbnail"><img id="art" src="first.jpg" srcset="first-2x.jpg 2x"></a>
    <img src="https://i.ytimg.com/vi_webp/abcdefghijk/hqdefault.webp" id="mobile">
    <img id="avatar" src="https://yt3.ggpht.com/123">
    <a href="https://youtube.com.invalid/watch?v=abcdefghijk"><img class="video-thumbnail-img" id="other"></a>
    <a href="/watch?v=bad"><img class="video-thumbnail-img" id="invalid"></a>
  `, true);
  const art = doc.getElementById("art");
  const mobile = doc.getElementById("mobile");
  const stop = apply({ ...videoEditsOnly, youtubeThumbnails: "random" });
  const originalStill = art.srcset;
  assert.match(originalStill, /^https:\/\/i\.ytimg\.com\/vi\/abcdefghijk\/hq[123]\.jpg$/);
  assert.equal(mobile.srcset, originalStill);
  assert.equal(art.getAttribute("src"), "first.jpg");
  for (const id of ["avatar", "other", "invalid"]) assert.equal(doc.getElementById(id).srcset, "", id);
  art.dispatchEvent(new window.Event("error"));
  await Promise.resolve();
  assert.equal(art.srcset, "first-2x.jpg 2x");
  art.parentElement.href = "/live/123456789_-";
  art.src = "second.jpg";
  art.srcset = "second-2x.jpg 2x";
  doc.body.insertAdjacentHTML("beforeend", '<a href="/shorts/abcdefghijk"><img class="video-thumbnail-img" id="late"></a>');
  await Promise.resolve();
  assert.match(art.srcset, /\/123456789_-\/hq[123]\.jpg$/);
  const late = doc.getElementById("late");
  assert.equal(late.srcset, originalStill);
  late.remove();
  await Promise.resolve();
  assert.equal(late.hasAttribute("srcset"), false);
  stop();
  assert.equal(art.srcset, "second-2x.jpg 2x");
  assert.equal(art.getAttribute("src"), "second.jpg");
  assert.equal(mobile.hasAttribute("srcset"), false);
  art.parentElement.href = "/watch?v=abcdefghijk";
  await Promise.resolve();
  assert.equal(art.srcset, "second-2x.jpg 2x");
});

test("random stills wait for visibility and never overwrite newer artwork on teardown", t => {
  const { window, doc, apply } = page(t, "/", '<ytd-thumbnail><a href="/watch?v=abcdefghijk"><img id="art"></a></ytd-thumbnail>');
  const art = doc.getElementById("art");
  let notify, disconnected;
  window.IntersectionObserver = class {
    constructor(callback) { notify = callback; }
    observe(img) { assert.equal(img, art); }
    unobserve() {}
    disconnect() { disconnected = true; }
  };
  const stop = apply({ youtubeThumbnails: "random" });
  assert.equal(art.srcset, "");
  notify([{ target: art, isIntersecting: true }]);
  assert.match(art.srcset, /\/abcdefghijk\/hq[123]\.jpg$/);
  art.srcset = "new-thumbnail.jpg";
  stop();
  assert.ok(disconnected);
  notify([{ target: art, isIntersecting: true }]);
  assert.equal(art.srcset, "new-thumbnail.jpg");
});

test("recommendations and Shorts are independent and leave queue and player controls available", t => {
  const { apply, hidden, navigate } = page(t, "/live/abcdefghijk", `
    <ytm-watch>
      <yt-lockup-view-model id="suggestion"></yt-lockup-view-model>
      <ytm-playlist-panel-renderer><yt-lockup-view-model id="queue"><a href="/shorts/abcdefghijk"></a></yt-lockup-view-model></ytm-playlist-panel-renderer>
      <ytm-reel-shelf-renderer id="shorts"></ytm-reel-shelf-renderer>
    </ytm-watch>
    <div class="html5-video-player">
      <div id="playlist-suggestion" class="ytp-ce-playlist"></div>
      <div id="pause" class="ytp-pause-overlay"></div>
      <div class="ytp-autonav-endscreen-upnext-container">
        <div id="thumbnail" class="ytp-autonav-endscreen-upnext-thumbnail"></div>
        <button id="cancel" class="ytp-autonav-endscreen-upnext-cancel-button"></button>
      </div>
    </div>
    <yt-lockup-view-model id="short-card"><a href="/shorts/xyz"></a></yt-lockup-view-model>
    <ytm-pivot-bar-item-renderer id="nav" pivot-identifier="FEshorts"></ytm-pivot-bar-item-renderer>
  `, true);
  const stop = apply({ youtubeShorts: "off" });
  for (const id of ["suggestion", "playlist-suggestion", "pause", "thumbnail"]) assert.ok(hidden(id), id);
  for (const id of ["queue", "shorts", "short-card", "nav", "cancel"]) assert.ok(!hidden(id), id);
  navigate("/results?search_query=abc");
  assert.ok(!hidden("suggestion") && hidden("playlist-suggestion"));
  stop();
  apply({ youtubeRecommendations: "off" });
  for (const id of ["shorts", "short-card", "nav"]) assert.ok(hidden(id), id);
  for (const id of ["queue", "suggestion", "playlist-suggestion", "pause", "thumbnail"]) assert.ok(!hidden(id), id);
});

test("search recommendation shelves are distinct from standard results and Shorts", t => {
  const { apply, hidden, navigate } = page(t, "/results?search_query=abc", `
    <ytd-search>
      <ytd-video-renderer id="result"></ytd-video-renderer>
      <ytd-shelf-renderer id="people-watched"><ytd-vertical-list-renderer></ytd-vertical-list-renderer></ytd-shelf-renderer>
      <ytd-shelf-renderer id="channel"><ytd-channel-renderer></ytd-channel-renderer></ytd-shelf-renderer>
      <ytd-horizontal-card-list-renderer id="refinements"><ytd-search-refinement-card-renderer></ytd-search-refinement-card-renderer></ytd-horizontal-card-list-renderer>
      <ytd-reel-shelf-renderer id="shorts"></ytd-reel-shelf-renderer>
    </ytd-search>
    <ytm-search>
      <ytm-video-with-context-renderer id="mobile-result"></ytm-video-with-context-renderer>
      <ytm-shelf-renderer id="mobile-shelf"><ytm-vertical-list-renderer></ytm-vertical-list-renderer></ytm-shelf-renderer>
    </ytm-search>
  `);
  apply({ youtubeShorts: "off" });
  for (const id of ["result", "channel", "shorts", "mobile-result"]) assert.ok(!hidden(id), id);
  for (const id of ["people-watched", "refinements", "mobile-shelf"]) assert.ok(hidden(id), id);
  navigate("/feed/subscriptions");
  for (const id of ["people-watched", "refinements", "mobile-shelf"]) assert.ok(!hidden(id), id);
});

test("search hides the Shorts filter and shopping shelf without matching actual videos", async t => {
  const { doc, apply, navigate, hidden } = page(t, "/results?search_query=phone", `
    <div role="tablist"><button role="tab" id="all">All</button><button role="tab" id="chip">Shorts</button></div>
    <ytd-shelf-renderer id="shop"><h2>Shop from Shorts</h2><button>Show more</button></ytd-shelf-renderer>
    <ytd-video-renderer><h2 id="video">Shorts</h2></ytd-video-renderer>
    <h2 id="related">Shorts and other stories</h2>
  `);
  const stop = apply();
  assert.ok(hidden("chip") && hidden("shop"));
  assert.ok(!hidden("all") && !hidden("video") && !hidden("related"));
  doc.getElementById("chip").firstChild.data = "Live";
  doc.body.insertAdjacentHTML("beforeend", '<ytm-chip-cloud-chip-renderer id="mobile">Shorts</ytm-chip-cloud-chip-renderer>');
  await Promise.resolve();
  assert.ok(!hidden("chip") && hidden("mobile"));
  navigate("/feed/subscriptions");
  assert.ok(!hidden("mobile") && !hidden("shop"));
  navigate("/results?search_query=video");
  assert.ok(hidden("mobile"));
  stop();
  assert.ok(!hidden("shop") && !hidden("mobile"));
  apply({ youtubeShorts: "off" });
  assert.ok(!hidden("shop") && !hidden("mobile"));
});

test("ad cards are independent of recommendations and preserve player controls and actual videos", t => {
  const { hidden, apply } = page(t, "/watch?v=abcdefghijk", `
    <ytd-rich-item-renderer id="slot"><ytd-ad-slot-renderer></ytd-ad-slot-renderer></ytd-rich-item-renderer>
    <ytm-promoted-video-renderer id="phone"></ytm-promoted-video-renderer>
    <ytd-rich-item-renderer id="video">A video about ads</ytd-rich-item-renderer>
    <button class="ytp-ad-skip-button" id="skip">Skip</button>`);
  const stop = apply({ youtubeAdCards: "on", youtubeRecommendations: "off", youtubeSubscriptions: "off", youtubeShorts: "off" });
  assert.ok(hidden("slot") && hidden("phone"));
  assert.ok(!hidden("video") && !hidden("skip"));
  stop();
  assert.ok(!hidden("slot") && !hidden("phone"));
});
