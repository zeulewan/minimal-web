// SPDX-License-Identifier: MIT
import { siteForHost } from "../../../sites.js";
import applyTitles from "./dearrow.js";
import applyThumbnails from "./youtubeThumbnails.js";

const subscriptions = "/feed/subscriptions";
const subscriptionsLink = 'a[href*="/feed/subscriptions"], ytm-pivot-bar-item-renderer[pivot-identifier="FEsubscriptions"], ytm-pivot-bar-item-renderer .pivot-subs';
const desktopAccount = "ytd-masthead button#avatar-btn";
const subscriptionsSignal = subscriptionsLink + ", " + desktopAccount;
const pivotItem = "ytm-pivot-bar-item-renderer";
const redirectKey = "minimal-web.youtube.redirect";
const redirectDelay = 10000;

// Scope all desktop layout changes to the guide and masthead. The mobile
// bottom bar, text search, account menu and in-player controls are separate.
const sidebar = [
  "ytd-mini-guide-renderer", "ytd-guide-renderer", "tp-yt-app-drawer#guide",
  "ytd-app #guide-wrapper", "ytd-masthead #guide-button", "ytd-masthead #guide-button-container",
];
const fullWidth = `
  ytd-app {
    --ytd-mini-guide-width: 0px !important;
    --ytd-guide-width: 0px !important;
  }
  ytd-app ytd-page-manager#page-manager { margin-inline-start: 0 !important; }
`;
const header = [
  "ytd-masthead ytd-topbar-logo-renderer", "ytd-masthead #logo",
  "ytd-masthead #voice-search-button", "ytd-masthead ytd-notification-topbar-button-renderer",
  'ytd-masthead #buttons ytd-button-renderer:has(button[aria-label="Create" i])',
  'ytd-masthead [aria-label="Create" i]', 'ytd-masthead [aria-label="Search with your voice" i]',
  "button.mobile-topbar-header-endpoint",
];
const homeNav = [
  'ytm-pivot-bar-item-renderer[pivot-identifier="FEwhat_to_watch"]',
  "ytm-pivot-bar-item-renderer.minimal-web-home",
  ':is(ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer, ytm-pivot-bar-item-renderer):has(a[href="/"])',
  ':is(ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer):has(a[title="Home" i], a[aria-label="Home" i])',
];
const channelStrip = [
  "ytm-channel-list-sub-menu-renderer", "ytd-channel-list-sub-menu-renderer",
  "ytm-horizontal-card-list-renderer:has(ytm-channel-list-item-renderer)",
  "ytm-horizontal-card-list-renderer:has(ytm-channel-renderer)",
  "ytm-horizontal-list-renderer:has(ytm-channel-list-item-renderer)",
];

// Hide dedicated ad surfaces only. Leave playback, ad skip controls and
// creator sponsorship disclosures intact.
const adCards = [
  "ytd-ad-slot-renderer", "ytm-ad-slot-renderer", "ytd-display-ad-renderer",
  "ytd-promoted-video-renderer", "ytm-promoted-video-renderer",
  "ytd-in-feed-ad-layout-renderer", "ytm-in-feed-ad-layout-renderer",
  "ytd-promoted-sparkles-web-renderer", "ytm-promoted-sparkles-web-renderer",
  "ytd-banner-promo-renderer", "ytd-companion-slot-renderer",
  "ytd-rich-item-renderer:has(ytd-ad-slot-renderer)",
  "ytm-rich-item-renderer:has(ytm-ad-slot-renderer)",
  "ytd-masthead-ad-v3-renderer", "ytm-companion-ad-renderer",
];

const homeFeed = [
  'ytd-browse[page-subtype="home"] ytd-rich-grid-renderer',
  "ytd-browse:not([page-subtype]) ytd-rich-grid-renderer",
  "ytm-browse ytm-rich-grid-renderer",
  "ytm-browse ytm-single-column-browse-results-renderer ytm-item-section-renderer",
  "ytm-browse ytm-rich-section-renderer",
  "ytm-browse ytm-section-list-renderer ytm-video-with-context-renderer",
  "ytd-feed-filter-chip-bar-renderer",
  "ytm-feed-filter-chip-bar-renderer",
];

// "People also watched" / "For you" are grouped separately from actual
// search results. Keep ordinary results, channels, playlists and Shorts.
const searchSuggestions = [
  "ytd-search ytd-shelf-renderer:has(ytd-vertical-list-renderer)",
  "ytm-search ytm-shelf-renderer:has(ytm-vertical-list-renderer)",
  "ytd-search ytd-horizontal-card-list-renderer:has(ytd-search-refinement-card-renderer)",
  "ytm-search ytm-horizontal-card-list-renderer:has(ytm-search-refinement-card-renderer)",
];

const suggestedVideos = [
  "ytd-watch-next-secondary-results-renderer:not(:has(ytd-playlist-panel-renderer))",
  "ytd-watch-flexy #related:not(:has(ytd-playlist-panel-renderer))",
  "ytd-watch-grid #related:not(:has(ytd-playlist-panel-renderer))",
  "ytd-watch-grid #related-videos",
  "ytd-watch-next-secondary-results-renderer :is(ytd-compact-video-renderer, yt-lockup-view-model):not(ytd-playlist-panel-renderer *)",
  "ytm-watch #related:not(:has(ytm-playlist-panel-renderer))",
  "ytm-watch .related-items:not(:has(ytm-playlist-panel-renderer))",
  "ytm-watch-next-secondary-results-renderer:not(:has(ytm-playlist-panel-renderer))",
  'ytm-watch ytm-item-section-renderer[data-content-type="related"]',
  'ytm-watch ytm-item-section-renderer[data-content-type="watch-next-feed"]',
  "ytm-watch ytm-video-with-context-renderer:not(ytm-playlist-panel-renderer *)",
  "ytm-watch ytm-compact-video-renderer:not(ytm-playlist-panel-renderer *)",
  "ytm-watch ytm-lockup-view-model:not(ytm-playlist-panel-renderer *)",
  "ytm-watch yt-lockup-view-model:not(ytm-playlist-panel-renderer *)",
];

// Player recommendations can also appear in the mini player on other routes.
// Keep playback controls, replay and autoplay cancellation accessible.
const playerSuggestions = [
  ".html5-video-player .ytp-videowall-still",
  ".html5-video-player .ytp-modern-videowall-still",
  ".html5-video-player .ytp-ce-video",
  ".html5-video-player .ytp-ce-playlist",
  ".html5-video-player .ytp-suggestion-link",
  ".html5-video-player .ytp-pause-overlay",
  ".html5-video-player .ytp-autonav-endscreen-upnext-thumbnail",
  ".html5-video-player .ytp-autonav-endscreen-upnext-title",
  ".html5-video-player .ytp-autonav-endscreen-upnext-author",
  ".html5-video-player .ytp-autonav-endscreen-upnext-background",
];

// Individual Shorts can still be watched in the ordinary video player.
// Leave the queue and playlist controls intact.
const shorts = [
  "ytd-reel-shelf-renderer",
  "ytm-reel-shelf-renderer",
  "ytm-shorts-lockup-view-model",
  "ytm-shorts-lockup-view-model-v2",
  "yt-shorts-lockup-view-model",
  "ytm-reel-item-renderer",
  "ytd-reel-item-renderer",
  "ytd-rich-shelf-renderer[is-shorts]",
  'ytd-rich-item-renderer:has(a[href^="/shorts/"])',
  'ytd-video-renderer:has(a[href^="/shorts/"])',
  'ytm-video-with-context-renderer:has(a[href^="/shorts/"])',
  'ytm-rich-item-renderer:has(a[href^="/shorts/"])',
  ':is(yt-lockup-view-model, ytm-lockup-view-model, ytd-compact-video-renderer, ytm-compact-video-renderer, ytd-grid-video-renderer):has(a[href^="/shorts/"]):not(ytd-playlist-panel-renderer *, ytm-playlist-panel-renderer *)',
  'ytm-pivot-bar-item-renderer[pivot-identifier="FEshorts"]',
  "ytm-pivot-bar-item-renderer:has(.pivot-shorts)",
  ':is(ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer, ytm-pivot-bar-item-renderer):has(a[href="/shorts"], a[href^="/shorts/"])',
  // The expanded desktop guide can render a button-like link without href.
  ':is(ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer):has(a[title="Shorts" i], a[aria-label="Shorts" i])',
  'a:is([href="/shorts"], [href="/shorts/"])',
];

// Search chips and shopping shelves may have no link or stable identifier.
// Match only their own labels, never a video title containing the word Shorts.
const searchChip = 'yt-chip-cloud-chip-renderer, ytm-chip-cloud-chip-renderer, yt-chip-view-model, [role="tab"]';
const searchHeading = 'h2, [role="heading"][aria-level="2"]';
const shortsShelf = 'ytd-reel-shelf-renderer, ytm-reel-shelf-renderer, ytd-rich-shelf-renderer, yt-horizontal-list-renderer, ytd-shelf-renderer, ytm-shelf-renderer, grid-shelf-view-model, yt-grid-shelf-view-model, yt-shelf-view-model';
const searchMarker = "minimal-web-shorts-search";

function searchShortcuts(doc) {
  const marked = new Set();
  let observer;
  const labels = searchChip + ", " + searchHeading;
  function clear() {
    observer?.disconnect();
    observer = undefined;
    for (const node of marked) node.classList.remove(searchMarker);
    marked.clear();
  }
  function refresh() {
    const next = new Set();
    for (const node of doc.querySelectorAll(labels)) {
      const name = (node.getAttribute("aria-label") || node.textContent).trim();
      if (node.matches(searchChip)) {
        if (/^shorts$/i.test(name)) next.add(node);
      } else if (/^(shop from )?shorts$/i.test(name) && !node.closest('a, ytd-video-renderer, yt-lockup-view-model, ytm-video-with-context-renderer')) {
        next.add(node.closest(shortsShelf) || node);
      }
    }
    for (const node of marked) {
      if (!next.has(node)) {
        node.classList.remove(searchMarker);
        marked.delete(node);
      }
    }
    for (const node of next) {
      node.classList.add(searchMarker);
      marked.add(node);
    }
  }
  function affected(record) {
    if (record.target.parentElement?.closest(labels)) return true;
    if (record.target.nodeType === 1 && record.target.matches(labels)) return true;
    return [...record.addedNodes, ...record.removedNodes].some(node =>
      node.nodeType === 1 && (node.matches(labels) || node.querySelector(labels))
    );
  }
  function start() {
    if (!observer) {
      observer = new doc.defaultView.MutationObserver(records => {
        if (records.some(affected)) refresh();
      });
      observer.observe(doc.documentElement, {
        subtree: true, characterData: true, childList: true, attributeFilter: ["aria-label"],
      });
    }
    refresh();
  }
  return { clear, start };
}

function isSubscriptions(link) {
  if (link.matches("[data-minimal-web-subscriptions]") || link.closest('[aria-disabled="true"], [disabled]')) return false;
  if (link.localName === "ytm-pivot-bar-item-renderer" || link.matches(".pivot-subs")) return true;
  return link.origin === link.ownerDocument.location.origin && /^\/feed\/subscriptions\/?$/.test(link.pathname);
}

// Some mobile guests see only Home, Shorts and You. Give them a route to
// Subscriptions without using that extra link as a signal to redirect.
function mobileSubscriptions(doc, onReady) {
  const link = doc.createElement("a");
  link.href = subscriptions;
  link.textContent = "Subscriptions";
  link.setAttribute("data-minimal-web-subscriptions", "");
  link.style.cssText = "flex:1;display:flex;align-items:center;justify-content:center;color:inherit;font-size:12px;text-decoration:none";
  let bar;
  // Observe label and class changes only on the small bottom strip.
  const observer = new doc.defaultView.MutationObserver(() => {
    sync();
    onReady();
  });
  function sync() {
    if (!bar?.isConnected) {
      observer.disconnect();
      bar = doc.querySelector(pivotItem)?.parentElement;
      if (!bar) return;
      observer.observe(bar, {
        subtree: true, childList: true, characterData: true,
        attributeFilter: ["class", "aria-label", "pivot-identifier", "href"],
      });
    }
    // Mobile Safari uses buttons with no href or pivot ID. The Home tab
    // can also lack a distinguishing class, so check its own exact label.
    for (const item of bar.querySelectorAll(pivotItem)) {
      const tab = item.querySelector(".pivot-bar-item-tab");
      const label = tab?.getAttribute("aria-label") || tab?.textContent || "";
      item.classList.toggle("minimal-web-home", /^home$/i.test(label.trim()));
    }
    if (Array.from(bar.querySelectorAll(subscriptionsLink)).some(isSubscriptions)) link.remove();
    else if (link.parentElement !== bar) bar.prepend(link);
  }
  function remove() {
    observer.disconnect();
    link.remove();
    for (const item of doc.querySelectorAll("ytm-pivot-bar-item-renderer.minimal-web-home")) item.classList.remove("minimal-web-home");
  }
  return { sync, remove, connected: () => bar?.isConnected };
}

function replaceOnce(view, target, key, marker = "") {
  try {
    // A signed-out session may bounce back to Home. Never keep redirecting
    // across documents, even if the browser blocks access to session storage.
    const now = Date.now();
    const [stamp, last = ""] = (view.sessionStorage.getItem(key) || "").split(":");
    const previous = Number(stamp);
    if (last === marker && previous <= now && previous > now - redirectDelay) return;
    view.sessionStorage.setItem(key, marker ? now + ":" + marker : String(now));
  } catch {
    return;
  }
  view.location.replace(target);
}

function trySubscriptions(doc) {
  const signedOut = doc.querySelector('ytd-masthead a[href*="accounts.google.com/ServiceLogin"], ytm-mobile-topbar-renderer a[href*="accounts.google.com/ServiceLogin"]');
  // A late-loading guide must not interrupt a search or a sign-in.
  if (signedOut || doc.querySelector('input[type="password"], dialog[open]') || doc.activeElement?.closest('[role="dialog"]')) return true;
  const search = doc.querySelector('input[name="search_query"], input[type="search"]');
  if (search && (search === doc.activeElement || search.value)) return true;
  // On small desktop windows the collapsed guide can remain unrendered.
  if (!doc.querySelector(desktopAccount) && !Array.from(doc.querySelectorAll(subscriptionsLink)).some(isSubscriptions)) return false;
  replaceOnce(doc.defaultView, subscriptions, redirectKey);
  return true;
}

function leaveShorts(view) {
  const { pathname, search, hash } = view.location;
  if (/^\/shorts\/?$/.test(pathname)) return replaceOnce(view, subscriptions, redirectKey + ".shorts-feed");
  const id = pathname.match(/^\/shorts\/([\w-]{11})\/?$/)?.[1];
  if (!id) return;
  const params = new URLSearchParams(search);
  params.delete("v");
  const rest = params.toString();
  // Distinguish a bounce back to this Short from opening a different one.
  // Keep only the latest checksum in this tab, never a list of IDs or URLs.
  let checksum = 0;
  for (const char of id) checksum = (Math.imul(31, checksum) + char.charCodeAt(0)) >>> 0;
  replaceOnce(view, `/watch?v=${id}${rest ? "&" + rest : ""}${hash}`, redirectKey + ".shorts", String(checksum));
}

export default function applyYouTube(settings, doc = document) {
  const view = doc.defaultView;
  if (settings.extensionStatus === "off" || settings.youtubeEnabled === "off" || siteForHost(view.location.hostname) !== "youtube") return () => {};
  const style = doc.createElement("style");
  style.id = "minimal-web-youtube";
  const recommendations = settings.youtubeRecommendations === "on";
  const hideShorts = settings.youtubeShorts === "on";
  const redirect = settings.youtubeSubscriptions === "on";
  const hideChannels = settings.youtubeSubscriptionBar === "on";
  const hideSidebar = settings.youtubeSidebar === "on";
  const hideHeader = settings.youtubeHeader === "on";
  const stopTitles = applyTitles(settings, doc);
  const stopThumbnails = applyThumbnails(settings, doc);
  function stopVideoEdits() {
    stopTitles();
    stopThumbnails();
  }
  const hideAds = settings.youtubeAdCards === "on";
  if (!recommendations && !hideShorts && !redirect && !hideAds && !hideChannels && !hideSidebar && !hideHeader) return stopVideoEdits;

  const shortcuts = searchShortcuts(doc);
  const mobile = redirect && (view.location.hostname === "m.youtube.com" || doc.querySelector("ytm-app, ytm-pivot-bar-renderer")) &&
    mobileSubscriptions(doc, schedule);
  let lastURL;
  let waitingForLink = false;
  let timer;
  function update() {
    const { href, pathname, search, hash } = view.location;
    if (href !== lastURL) {
      lastURL = href;
      // Mobile Safari can land on Home with YouTube's ra parameter. Keep
      // explicit app, authentication and search routes under site control.
      waitingForLink = redirect && pathname === "/" && !hash &&
        (!search || Array.from(new URLSearchParams(search).keys()).every(key => key === "ra"));
      const hidden = hideAds ? [...adCards] : [];
      if (hideSidebar) hidden.push(...sidebar);
      if (hideHeader) hidden.push(...header);
      if (redirect) hidden.push(...homeNav);
      if (hideChannels && /^\/feed\/subscriptions\/?$/.test(pathname)) hidden.push(...channelStrip);
      if (hideShorts && pathname === "/results") {
        shortcuts.start();
        hidden.push("." + searchMarker);
      } else shortcuts.clear();
      if (recommendations) hidden.push(...playerSuggestions);
      if (recommendations && pathname === "/") hidden.push(...homeFeed);
      if (recommendations && pathname === "/results") hidden.push(...searchSuggestions);
      if (recommendations && (pathname === "/watch" || pathname.startsWith("/live/"))) hidden.push(...suggestedVideos);
      if (hideShorts) {
        leaveShorts(view);
        if (!pathname.startsWith("/shorts/")) hidden.push(...shorts);
      }
      const css = hidden.map(selector => selector + " { display: none !important; }").join("\n") +
        (hideSidebar ? fullWidth : "");
      if (css !== style.textContent) style.textContent = css;
      if (css && !style.isConnected) (doc.head || doc.documentElement).appendChild(style);
      if (!css) style.remove();
    }
    if (mobile) mobile.sync();
    if (waitingForLink && trySubscriptions(doc)) waitingForLink = false;
  }

  // YouTube swaps views without reloading. Some mobile transitions do not
  // emit the desktop navigation event, and the guide can arrive late.
  function schedule() {
    if (!waitingForLink || timer) return;
    timer = view.setTimeout(() => {
      timer = undefined;
      update();
    }, 150);
  }
  function inserted(records, selector) {
    return records.some(record => record.type === "attributes" ? record.target.matches(selector) :
      Array.from(record.addedNodes).some(node => node.nodeType === 1 && (node.matches(selector) || node.querySelector(selector)))
    );
  }
  const observer = new view.MutationObserver(records => {
    if (view.location.href !== lastURL) return update();
    if (mobile && !mobile.connected() && inserted(records, pivotItem)) mobile.sync();
    if (waitingForLink && !timer && inserted(records, subscriptionsSignal)) schedule();
  });
  observer.observe(doc.documentElement, { childList: true, subtree: true, attributeFilter: ["href", "pivot-identifier"] });
  doc.addEventListener("yt-navigate-finish", update);
  view.addEventListener("popstate", update);
  view.addEventListener("pageshow", update);
  update();

  return () => {
    observer.disconnect();
    view.clearTimeout(timer);
    doc.removeEventListener("yt-navigate-finish", update);
    view.removeEventListener("popstate", update);
    view.removeEventListener("pageshow", update);
    style.remove();
    if (mobile) mobile.remove();
    shortcuts.clear();
    stopVideoEdits();
  };
}
