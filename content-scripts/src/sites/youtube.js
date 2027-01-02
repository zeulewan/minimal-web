// SPDX-License-Identifier: MIT
import { siteForHost } from "../../../sites.js";
import applyTitles from "./dearrow.js";
import applyThumbnails from "./youtubeThumbnails.js";

const subscriptions = "/feed/subscriptions";
const subscriptionsLink = `a[href$="${subscriptions}"]`;
const redirectKey = "minimal-web.youtube.redirect";
const redirectDelay = 10000;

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

// Match individual discovery cards and shelves. A Short deliberately opened
// by URL and items in a watch queue or playlist still have a working player.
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
  ':is(ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer, ytm-pivot-bar-item-renderer):has(a:is([href="/shorts"], [href="/shorts/"]))',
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

function trySubscriptions(doc) {
  const view = doc.defaultView;
  const signedOut = doc.querySelector('ytd-masthead a[href*="accounts.google.com/ServiceLogin"], ytm-mobile-topbar-renderer a[href*="accounts.google.com/ServiceLogin"]');
  // A late-loading guide must not interrupt a search or a sign-in.
  if (signedOut || doc.querySelector('input[type="password"], dialog[open]') || doc.activeElement?.closest('[role="dialog"]')) return true;
  const search = doc.querySelector('input[name="search_query"], input[type="search"]');
  if (search && (search === doc.activeElement || search.value)) return true;
  const links = doc.querySelectorAll(subscriptionsLink);
  const available = Array.from(links).some(link =>
    link.href === view.location.origin + subscriptions && !link.closest('[aria-disabled="true"], [disabled]')
  );
  if (!available) return false;
  try {
    // A signed-out session may bounce back to Home. Never keep redirecting
    // across documents, even if the browser blocks access to session storage.
    const now = Date.now();
    const previous = Number(view.sessionStorage.getItem(redirectKey));
    if (previous <= now && previous > now - redirectDelay) return true;
    view.sessionStorage.setItem(redirectKey, String(now));
  } catch {
    return true;
  }
  view.location.replace(subscriptions);
  return true;
}

export default function applyYouTube(settings, doc = document) {
  const view = doc.defaultView;
  if (settings.extensionStatus === "off" || settings.youtubeEnabled === "off" || siteForHost(view.location.hostname) !== "youtube") return () => {};
  const style = doc.createElement("style");
  style.id = "minimal-web-youtube";
  const recommendations = settings.youtubeRecommendations === "on";
  const hideShorts = settings.youtubeShorts === "on";
  const redirect = settings.youtubeSubscriptions === "on";
  const stopTitles = applyTitles(settings, doc);
  const stopThumbnails = applyThumbnails(settings, doc);
  function stopVideoEdits() {
    stopTitles();
    stopThumbnails();
  }
  const hideAds = settings.youtubeAdCards === "on";
  if (!recommendations && !hideShorts && !redirect && !hideAds) return stopVideoEdits;

  const shortcuts = searchShortcuts(doc);
  let lastURL;
  let waitingForLink = false;
  let timer;
  function update() {
    const { href, pathname, search, hash } = view.location;
    if (href !== lastURL) {
      lastURL = href;
      waitingForLink = redirect && pathname === "/" && !search && !hash;
      const hidden = hideAds ? [...adCards] : [];
      if (hideShorts && pathname === "/results") {
        shortcuts.start();
        hidden.push("." + searchMarker);
      } else shortcuts.clear();
      if (recommendations) hidden.push(...playerSuggestions);
      if (recommendations && pathname === "/") hidden.push(...homeFeed);
      if (recommendations && pathname === "/results") hidden.push(...searchSuggestions);
      if (recommendations && (pathname === "/watch" || pathname.startsWith("/live/"))) hidden.push(...suggestedVideos);
      if (hideShorts && !pathname.startsWith("/shorts/")) hidden.push(...shorts);
      const css = hidden.map(selector => selector + " { display: none !important; }").join("\n");
      if (css !== style.textContent) style.textContent = css;
      if (css && !style.isConnected) (doc.head || doc.documentElement).appendChild(style);
      if (!css) style.remove();
    }
    if (waitingForLink && trySubscriptions(doc)) waitingForLink = false;
  }

  // YouTube swaps views without reloading. Some mobile transitions do not
  // emit the desktop navigation event, and the guide can arrive late.
  const observer = new view.MutationObserver(records => {
    if (view.location.href !== lastURL) return update();
    if (!waitingForLink || timer) return;
    const changedLink = records.some(record =>
      record.type === "attributes" ? record.target.matches(subscriptionsLink) :
        Array.from(record.addedNodes).some(node => node.nodeType === 1 && (node.matches(subscriptionsLink) || node.querySelector(subscriptionsLink)))
    );
    if (changedLink) {
      timer = view.setTimeout(() => {
        timer = undefined;
        update();
      }, 150);
    }
  });
  observer.observe(doc.documentElement, { childList: true, subtree: true, attributeFilter: ["href"] });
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
    shortcuts.clear();
    stopVideoEdits();
  };
}
