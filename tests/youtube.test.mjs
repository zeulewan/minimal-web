import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import applyYouTube from "../content-scripts/src/sites/youtube.js";

const legacyOff = {
  youtubeSubscriptions: "off", youtubeSubscriptionBar: "off", youtubeRecommendations: "off",
  youtubeShorts: "off", youtubeSidebar: "off", youtubeHeader: "off", youtubeAdCards: "off",
};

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
    cleanup = applyYouTube(overrides, owner);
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
  for (const path of ["/feed/subscriptions", "/watch?v=0", "/playlist?list=0", "/?persist_app=1", "/#search", "/@channel"]) navigate(path);
  doc.body.insertAdjacentHTML("beforeend", '<ytm-mobile-topbar-renderer><a href="https://accounts.google.com/ServiceLogin"></a></ytm-mobile-topbar-renderer>');
  navigate("/");
  assert.deepEqual(redirected, []);
  stop();
  doc.querySelector("ytm-mobile-topbar-renderer").remove();
  apply({ youtubeEnabled: "off" });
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
  apply({ extensionStatus: "off" });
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

test("YouTube filters Shorts on search and subscription pages, preserving standard video links even during direct Shorts navigation", t => {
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
  assert.ok(hidden("short") && hidden("shelf"));
  navigate("/results?search_query=cats");
  stop();
  apply({ youtubeEnabled: "off" });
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
  const stopOther = applyYouTube({}, other.window.document);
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
  const stop = apply({ youtubeThumbnails: "hidden", youtubeTitles: "clean" });
  assert.equal(title.textContent, "Great video!");
  assert.ok(hidden("art") && hidden("modern"));
  assert.ok(hidden("shorts"));
  for (const id of ["video-title", "avatar", "player", "queue"]) assert.ok(!hidden(id), id);
  stop();
  assert.equal(title.textContent, "GREAT VIDEO!!!");
  assert.ok(!hidden("art") && !hidden("modern"));
  const revert = apply({ youtubeThumbnails: "grayscale" });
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
  const stop = apply({ youtubeThumbnails: "random" });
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

test("recommendations and Shorts stay hidden with obsolete settings and leave queue and player controls available", t => {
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
  const stop = apply(legacyOff);
  for (const id of ["suggestion", "playlist-suggestion", "pause", "thumbnail", "shorts", "short-card", "nav"]) assert.ok(hidden(id), id);
  for (const id of ["queue", "cancel"]) assert.ok(!hidden(id), id);
  navigate("/results?search_query=abc");
  assert.ok(!hidden("suggestion") && hidden("playlist-suggestion") && hidden("shorts"));
  stop();
  for (const id of ["shorts", "short-card", "nav", "suggestion", "playlist-suggestion", "pause", "thumbnail"]) assert.ok(!hidden(id), id);
});

test("search recommendation shelves and Shorts are distinct from standard results", t => {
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
  apply();
  assert.ok(hidden("shorts"));
  for (const id of ["result", "channel", "mobile-result"]) assert.ok(!hidden(id), id);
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
  apply({ extensionStatus: "off" });
  assert.ok(!hidden("shop") && !hidden("mobile"));
});

test("ad cards stay hidden with obsolete settings and preserve player controls and actual videos", t => {
  const { hidden, apply } = page(t, "/watch?v=abcdefghijk", `
    <ytd-rich-item-renderer id="slot"><ytd-ad-slot-renderer></ytd-ad-slot-renderer></ytd-rich-item-renderer>
    <ytm-promoted-video-renderer id="phone"></ytm-promoted-video-renderer>
    <ytd-rich-item-renderer id="video">A video about ads</ytd-rich-item-renderer>
    <button class="ytp-ad-skip-button" id="skip">Skip</button>`);
  const stop = apply(legacyOff);
  assert.ok(hidden("slot") && hidden("phone"));
  assert.ok(!hidden("video") && !hidden("skip"));
  stop();
  assert.ok(!hidden("slot") && !hidden("phone"));
});

test("desktop sidebar and header hide together, restoring full navigation and retaining account and Search", t => {
  const { apply, doc, window, hidden } = page(t, "/feed/subscriptions", `
    <ytd-app><div id="content">
      <ytd-masthead>
        <div id="start"><button id="guide-button"></button><ytd-topbar-logo-renderer id="logo"></ytd-topbar-logo-renderer></div>
        <div id="center"><yt-searchbox><input id="search"></yt-searchbox><div id="voice-search-button"></div></div>
        <div id="end"><div id="buttons">
          <ytd-button-renderer id="create"><button aria-label="Create"></button></ytd-button-renderer>
          <ytd-notification-topbar-button-renderer id="bell"></ytd-notification-topbar-button-renderer>
          <ytd-topbar-menu-button-renderer id="account"><button id="avatar-btn"></button></ytd-topbar-menu-button-renderer>
        </div></div>
      </ytd-masthead>
      <ytd-mini-guide-renderer id="small"></ytd-mini-guide-renderer>
      <tp-yt-app-drawer id="guide"><ytd-guide-renderer id="large"></ytd-guide-renderer></tp-yt-app-drawer>
      <ytd-page-manager id="page-manager"><button id="create-post" aria-label="Create"></button></ytd-page-manager>
    </div></ytd-app>`);
  const margin = () => window.getComputedStyle(doc.getElementById("page-manager")).marginInlineStart;
  const previous = margin();
  for (const configuration of [{}, legacyOff]) {
    const stop = apply(configuration);
    for (const id of ["small", "guide", "large", "guide-button"]) assert.ok(hidden(id), id);
    for (const id of ["create", "voice-search-button", "logo", "bell"]) assert.ok(hidden(id), id);
    for (const id of ["search", "account", "avatar-btn", "create-post", "page-manager"]) assert.ok(!hidden(id), id);
    assert.equal(margin(), "0");
    stop();
    for (const id of ["small", "large", "guide-button", "create", "voice-search-button", "logo", "bell"]) assert.ok(!hidden(id), id);
    assert.equal(margin(), previous);
  }
});

test("Home and Shorts nav hide on desktop, including Shorts links with a video ID", t => {
  const { apply, hidden } = page(t, "/feed/you", `
    <ytd-mini-guide-entry-renderer id="home"><a href="/">Home</a></ytd-mini-guide-entry-renderer>
    <ytd-guide-entry-renderer id="home-button"><a role="link" title="Home"></a></ytd-guide-entry-renderer>
    <ytd-mini-guide-entry-renderer id="shorts"><a href="/shorts/abcdefghijk">Shorts</a></ytd-mini-guide-entry-renderer>
    <ytd-mini-guide-entry-renderer id="subscriptions"><a href="/feed/subscriptions"></a></ytd-mini-guide-entry-renderer>
    <ytd-guide-entry-renderer id="you"><a href="/feed/you"></a></ytd-guide-entry-renderer>
    <a id="other" href="/">A description link</a>`);
  const stop = apply(legacyOff);
  for (const id of ["home", "home-button", "shorts"]) assert.ok(hidden(id), id);
  for (const id of ["you", "subscriptions", "other"]) assert.ok(!hidden(id), id);
  stop();
  for (const id of ["home", "home-button", "shorts"]) assert.ok(!hidden(id), id);
});

const mobileNav = `
  <ytm-mobile-topbar-renderer><button id="search">Search</button></ytm-mobile-topbar-renderer>
  <ytm-pivot-bar-renderer>
    <ytm-pivot-bar-item-renderer id="home" pivot-identifier="FEwhat_to_watch"></ytm-pivot-bar-item-renderer>
    <ytm-pivot-bar-item-renderer id="shorts" pivot-identifier="FEshorts"></ytm-pivot-bar-item-renderer>
    <ytm-pivot-bar-item-renderer id="you" pivot-identifier="FElibrary"><a href="/feed/you">You</a></ytm-pivot-bar-item-renderer>
  </ytm-pivot-bar-renderer>`;

test("mobile guests retain Search, You and a working Subscriptions link without forcing a redirect", async t => {
  const { apply, doc, hidden, redirected, navigate } = page(t, "/", mobileNav, true);
  const stop = apply();
  const fallback = () => doc.querySelectorAll("ytm-pivot-bar-renderer a[href='/feed/subscriptions']");
  assert.ok(hidden("home") && hidden("shorts"));
  assert.ok(!hidden("you") && !hidden("search"));
  assert.equal(fallback().length, 1);
  assert.equal(fallback()[0].textContent, "Subscriptions");
  for (const route of ["/feed/you", "/feed/library", "/feed/history", "/feed/subscriptions", "/results?search_query=cats", "/"]) {
    navigate(route);
    assert.equal(fallback().length, 1);
    assert.ok(!hidden("you") && !hidden("search"));
  }
  assert.deepEqual(redirected, []);
  const bar = doc.querySelector("ytm-pivot-bar-renderer");
  bar.insertAdjacentHTML("beforeend", '<ytm-pivot-bar-item-renderer id="native" pivot-identifier="FEsubscriptions">Subscriptions</ytm-pivot-bar-item-renderer>');
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(fallback().length, 0);
  assert.ok(!hidden("native"));
  assert.deepEqual(redirected, ["/feed/subscriptions"]);
  doc.getElementById("native").remove();
  await Promise.resolve();
  assert.equal(fallback().length, 1);
  stop();
  assert.equal(fallback().length, 0);
  assert.ok(!hidden("home") && !hidden("shorts"));
});

test("mobile subscriptions link replaces Home and only the channel strip on Subscriptions is hidden", t => {
  const { apply, hidden, redirected, doc, navigate } = page(t, "/", mobileNav + `
    <ytm-channel-list-sub-menu-renderer id="channels"></ytm-channel-list-sub-menu-renderer>
    <ytm-horizontal-card-list-renderer id="row"><ytm-channel-renderer></ytm-channel-renderer></ytm-horizontal-card-list-renderer>
    <ytm-horizontal-card-list-renderer id="other"></ytm-horizontal-card-list-renderer>
    <ytm-video-with-context-renderer id="video"><img id="avatar"></ytm-video-with-context-renderer>`, true);
  doc.getElementById("you").insertAdjacentHTML("beforebegin", '<ytm-pivot-bar-item-renderer id="native"><a href="/feed/subscriptions/?flow=1">Subscriptions</a></ytm-pivot-bar-item-renderer>');
  const stop = apply();
  assert.deepEqual(redirected, ["/feed/subscriptions"]);
  assert.equal(doc.querySelector("[data-minimal-web-subscriptions]"), null);
  navigate("/feed/subscriptions?flow=1");
  assert.ok(hidden("channels") && hidden("row"));
  for (const id of ["search", "native", "you", "other", "video", "avatar"]) assert.ok(!hidden(id), id);
  navigate("/feed/you");
  assert.ok(!hidden("channels") && !hidden("row"));
  navigate("/feed/subscriptions/");
  assert.ok(hidden("row"));
  stop();
  assert.ok(!hidden("channels") && !hidden("row"));
  apply(legacyOff);
  assert.ok(hidden("channels") && hidden("home") && hidden("shorts"));
});

test("Shorts landing and deep links open Subscriptions without affecting regular watch links", t => {
  for (const mobile of [true, false]) {
    const { apply, navigate, redirected } = page(t, "/shorts/", "", mobile);
    const stop = apply(legacyOff);
    navigate("/shorts/ab-cdef_ijk?t=52&v=other&list=L#t=60");
    assert.deepEqual(redirected, ["/feed/subscriptions", "/feed/subscriptions"]);
    navigate("/watch?v=ab-cdef_ijk");
    assert.equal(redirected.length, 2);
    navigate("/shorts/ab-cdef_ijk");
    navigate("/@channel/shorts");
    navigate("/shorts/extra/segments");
    assert.deepEqual(redirected.slice(2), ["/feed/subscriptions", "/@channel/videos", "/feed/subscriptions"]);
    stop();
    const off = page(t, "/shorts/abcdefghijk", "", mobile);
    off.apply({ youtubeEnabled: "off" });
    off.navigate("/shorts");
    assert.deepEqual(off.redirected, []);
  }
});

test("hidden thumbnails collapse duplicate artwork links and preserve sole links, queue controls, titles and playback", t => {
  const { apply, hidden } = page(t, "/feed/subscriptions", `
    <yt-lockup-view-model>
      <a class="ytLockupViewModelContentImage" id="art-link" href="/watch?v=abcdefghijk"><yt-thumbnail-view-model><img id="art"></yt-thumbnail-view-model></a>
      <h3><a href="/watch?v=abcdefghijk" id="title">Title</a></h3>
    </yt-lockup-view-model>
    <ytm-video-with-context-renderer>
      <div class="video-thumbnail-container-large" id="large"><img id="mobile"></div>
      <a href="/watch?v=abcdefghijk"><h3 class="media-item-headline" id="mobile-title">Title</h3></a>
    </ytm-video-with-context-renderer>
    <ytm-video-with-context-renderer>
      <a class="video-thumbnail-container-large" id="only-link" href="/watch?v=abcdefghijk"><img id="only"></a>
    </ytm-video-with-context-renderer>
    <ytd-video-renderer>
      <ytd-thumbnail id="box"><img id="desktop"><button id="queue">Queue</button></ytd-thumbnail>
      <a id="video-title" href="/watch?v=abcdefghijk">Title</a>
    </ytd-video-renderer>
    <ytm-video-preview id="preview"></ytm-video-preview>
    <video id="player"></video>`, true);
  const stop = apply({ youtubeThumbnails: "hidden" });
  for (const id of ["art-link", "art", "large", "mobile", "only", "desktop", "preview"]) assert.ok(hidden(id), id);
  for (const id of ["title", "mobile-title", "only-link", "box", "queue", "player"]) assert.ok(!hidden(id), id);
  stop();
  for (const id of ["art-link", "art", "large", "mobile", "only", "desktop", "preview"]) assert.ok(!hidden(id), id);
});

test("signed-in mobile pivots without links preserve You, Subscriptions and Search with compact video rows", t => {
  const { apply, doc, navigate, redirected, hidden } = page(t, "/", `
    <ytm-mobile-topbar-renderer>
      <button id="logo" class="mobile-topbar-header-endpoint"></button>
      <button id="search" class="icon-button topbar-button-search-button"></button>
    </ytm-mobile-topbar-renderer>
    <ytm-channel-list-sub-menu-renderer id="strip">
      <div class="YtmChannelListSubMenuAvatarRendererAvatars"><ytm-channel-list-sub-menu-avatar-renderer></ytm-channel-list-sub-menu-avatar-renderer></div>
    </ytm-channel-list-sub-menu-renderer>
    <ytm-video-with-context-renderer>
      <ytm-media-item class="use-vertical-layout">
        <a id="poster" class="media-item-thumbnail-container" aria-hidden="true" href="/watch?v=abcdefghijk">
          <ytm-thumbnail-cover class="video-thumbnail-container-large rounded-thumbnail"><img id="image" class="ytCoreImageHost video-thumbnail-img"></ytm-thumbnail-cover>
        </a>
        <div class="media-item-metadata"><a id="title" href="/watch?v=abcdefghijk"><h3 class="media-item-headline">Home</h3></a></div>
      </ytm-media-item>
    </ytm-video-with-context-renderer>
    <ytm-pivot-bar-renderer>
      <ytm-pivot-bar-item-renderer id="home"><div class="pivot-bar-item-tab" role="tab" aria-selected="true">Home</div></ytm-pivot-bar-item-renderer>
      <ytm-pivot-bar-item-renderer id="shorts"><div class="pivot-bar-item-tab pivot-shorts">Shorts</div></ytm-pivot-bar-item-renderer>
      <ytm-pivot-bar-item-renderer id="subs"><div class="pivot-bar-item-tab pivot-subs">Subscriptions</div></ytm-pivot-bar-item-renderer>
      <ytm-pivot-bar-item-renderer id="you"><div class="pivot-bar-item-tab pivot-you">You</div></ytm-pivot-bar-item-renderer>
    </ytm-pivot-bar-renderer>`, true);
  const stop = apply({ ...legacyOff, youtubeThumbnails: "hidden" });
  assert.deepEqual(redirected, ["/feed/subscriptions"]);
  assert.equal(doc.querySelector("[data-minimal-web-subscriptions]"), null);
  navigate("/feed/subscriptions");
  for (const id of ["logo", "strip", "home", "shorts", "poster", "image"]) assert.ok(hidden(id), id);
  for (const id of ["search", "you", "subs", "title"]) assert.ok(!hidden(id), id);
  stop();
  assert.equal(doc.querySelector(".minimal-web-home"), null);
  for (const id of ["logo", "strip", "home", "shorts", "poster", "image"]) assert.ok(!hidden(id), id);
});

test("a signed-in desktop account can open Subscriptions even if the guide was never rendered", async t => {
  const { apply, doc, redirected } = page(t, "/", "<ytd-masthead></ytd-masthead>");
  apply();
  assert.deepEqual(redirected, []);
  doc.querySelector("ytd-masthead").innerHTML = '<ytd-topbar-menu-button-renderer><button id="avatar-btn"></button></ytd-topbar-menu-button-renderer>';
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.deepEqual(redirected, ["/feed/subscriptions"]);
  const other = page(t, "/", '<ytd-masthead><button id="avatar-btn"></button><input type="search" value="music"></ytd-masthead>');
  other.apply();
  assert.deepEqual(other.redirected, []);
});

test("late and recycled mobile pivots are updated without duplicating links, including after bar replacement", async t => {
  const { doc, apply, hidden, redirected } = page(t, "/", "", true);
  const stop = apply();
  doc.body.innerHTML = `<ytm-pivot-bar-renderer>
    <ytm-pivot-bar-item-renderer id="home"><div class="pivot-bar-item-tab">Loading</div></ytm-pivot-bar-item-renderer>
    <ytm-pivot-bar-item-renderer id="pending"><div class="pivot-bar-item-tab">Subscriptions</div></ytm-pivot-bar-item-renderer>
  </ytm-pivot-bar-renderer>`;
  await Promise.resolve();
  const linkCount = () => doc.querySelectorAll("[data-minimal-web-subscriptions]").length;
  assert.equal(linkCount(), 1);
  doc.querySelector("#home div").firstChild.data = "Home";
  doc.querySelector("#pending div").classList.add("pivot-subs");
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.ok(hidden("home"));
  assert.equal(linkCount(), 0);
  assert.deepEqual(redirected, ["/feed/subscriptions"]);
  doc.querySelector("#home div").firstChild.data = "You";
  await Promise.resolve();
  assert.ok(!hidden("home"));
  doc.body.innerHTML = mobileNav;
  await Promise.resolve();
  assert.equal(linkCount(), 1);
  stop();
  doc.querySelector("#home").innerHTML = '<div class="pivot-bar-item-tab">Home</div>';
  await Promise.resolve();
  assert.equal(linkCount(), 0);
  assert.equal(doc.querySelector(".minimal-web-home"), null);
});

test("signed-in mobile Home with ra opens Subscriptions while preserving direct and explicit routes", t => {
  const markup = '<ytm-pivot-bar-renderer><ytm-pivot-bar-item-renderer><div class="pivot-bar-item-tab pivot-subs">Subscriptions</div></ytm-pivot-bar-item-renderer></ytm-pivot-bar-renderer>';
  const { apply, redirected, navigate } = page(t, "/feed/subscriptions", markup, true);
  apply();
  for (const path of ["/?ra=1&persist_app=1", "/?ra=1#search", "/?ra=1&search_query=video"]) navigate(path);
  assert.deepEqual(redirected, []);
  navigate("/?ra=1");
  assert.deepEqual(redirected, ["/feed/subscriptions"]);
  navigate("/feed/subscriptions?ra=1");
  assert.deepEqual(redirected, ["/feed/subscriptions"]);
  const initial = page(t, "/?ra=abc", markup, true);
  initial.apply();
  assert.deepEqual(initial.redirected, ["/feed/subscriptions"]);
});

test("consecutive direct Shorts always lead to Subscriptions without saving video identifiers", t => {
  const { apply, navigate, redirected, window } = page(t, "/", '<a href="/feed/subscriptions"></a>', true);
  apply();
  navigate("/feed/subscriptions");
  navigate("/shorts");
  navigate("/shorts/");
  navigate("/shorts/abcdefghijk");
  navigate("/watch?v=abcdefghijk");
  navigate("/shorts/abcdefghijk");
  navigate("/shorts/123456789_-");
  assert.deepEqual(redirected, Array(5).fill("/feed/subscriptions"));
  for (const value of Object.values(window.sessionStorage)) assert.match(value, /^\d+$/);
});

test("channel Shorts tabs lead to Videos and preserve ordinary channel pages, titles and playlist links", async t => {
  for (const mobile of [true, false]) {
    const { doc, navigate, apply, hidden, redirected } = page(t, "/@creator/shorts?view=0", `
      <yt-tab-shape id="tab"><a href="/@creator/shorts">Clips</a></yt-tab-shape>
      <div id="unlinked" role="tab">Shorts</div>
      <a id="videos" role="tab" href="/@creator/videos">Videos</a>
      <yt-lockup-view-model><h2 id="title">Shorts</h2></yt-lockup-view-model>
      <ytm-reel-video-renderer id="reel"></ytm-reel-video-renderer>
      <ytd-shorts id="shorts"></ytd-shorts>
      <ytd-playlist-panel-renderer><a id="item" href="/shorts/abcdefghijk">Playlist item</a></ytd-playlist-panel-renderer>`, mobile);
    const stop = apply(legacyOff);
    for (const id of ["tab", "unlinked", "reel", "shorts"]) assert.ok(hidden(id), id);
    for (const id of ["videos", "title", "item"]) assert.ok(!hidden(id), id);
    assert.deepEqual(redirected, ["/@creator/videos"]);
    navigate("/@creator/videos");
    navigate("/@creator/shorts/");
    navigate("/channel/ABC/shorts");
    navigate("/c/channel/shorts/");
    navigate("/user/name/shorts");
    navigate("/user/shorts");
    navigate("/@creator/shorts/extra");
    assert.deepEqual(redirected, ["/@creator/videos", "/@creator/videos", "/channel/ABC/videos", "/c/channel/videos", "/user/name/videos"]);
    doc.querySelector("#unlinked").textContent = "Playlists";
    await Promise.resolve();
    assert.ok(!hidden("unlinked"));
    stop();
    for (const id of ["tab", "reel", "shorts"]) assert.ok(!hidden(id), id);
  }
});

test("redirect guards and blocked session storage never reveal a Shorts feed", t => {
  for (const path of ["/shorts", "/feed/shorts/", "/shorts/abcdefghijk", "/shorts/bad", "/@creator/shorts"]) {
    const { apply, window, hidden, redirected } = page(t, path, '<ytm-shorts id="viewer"></ytm-shorts><ytm-reel-shelf-renderer id="reel"></ytm-reel-shelf-renderer>', true);
    Object.defineProperty(window, "sessionStorage", { get() { throw new Error("blocked"); } });
    apply(legacyOff);
    if (path.startsWith("/shorts/")) assert.deepEqual(redirected, ["/feed/subscriptions"]);
    if (path === "/@creator/shorts") assert.deepEqual(redirected, ["/@creator/videos"]);
    assert.ok(hidden("viewer") && hidden("reel"), path);
  }
});

test("master and YouTube switches each disable all fixed layout changes and redirects", t => {
  for (const disabled of [{ extensionStatus: "off" }, { youtubeEnabled: "off" }]) {
    const { apply, doc, hidden, navigate, redirected } = page(t, "/", mobileNav + `
      <a href="/feed/subscriptions"></a>
      <ytm-ad-slot-renderer id="ad"></ytm-ad-slot-renderer>
      <ytm-channel-list-sub-menu-renderer id="row"></ytm-channel-list-sub-menu-renderer>
      <ytm-shorts id="viewer"></ytm-shorts>
      <img id="preview" class="video-thumbnail-img">`, true);
    apply({ ...legacyOff, ...disabled, youtubeThumbnails: "hidden" });
    for (const route of ["/feed/subscriptions", "/shorts", "/shorts/abcdefghijk", "/@channel/shorts", "/"]) {
      navigate(route);
      for (const id of ["home", "shorts", "ad", "row", "viewer", "preview"]) assert.ok(!hidden(id), id);
    }
    assert.deepEqual(redirected, []);
    assert.equal(doc.querySelector("style, [data-minimal-web-subscriptions]"), null);
  }
});

test("a channel Shorts link inside the mobile feed cannot hide all subscriptions", t => {
  const { apply, hidden } = page(t, "/feed/subscriptions?ra=sample", `
    <ytm-browse><ytm-single-column-browse-results-renderer>
      <ytm-tab-renderer id="feed"><ytm-rich-grid-renderer>
        <ytm-rich-item-renderer id="video"><ytm-video-with-context-renderer>
          <ytm-media-item><a id="title" href="/watch?v=abcdefghijk">An ordinary video</a></ytm-media-item>
        </ytm-video-with-context-renderer></ytm-rich-item-renderer>
        <ytm-reel-shelf-renderer id="shorts"><a href="/@creator/shorts">Shorts</a></ytm-reel-shelf-renderer>
      </ytm-rich-grid-renderer></ytm-tab-renderer>
    </ytm-single-column-browse-results-renderer></ytm-browse>`, true);
  apply(legacyOff);
  for (const id of ["feed", "video", "title"]) assert.ok(!hidden(id), id);
  assert.ok(hidden("shorts"));
});
