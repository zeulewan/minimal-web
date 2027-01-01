// SPDX-License-Identifier: MIT
import { siteForHost } from "../../../sites.js";

const subscriptions = "/feed/subscriptions";
const subscriptionsLink = `a[href$="${subscriptions}"]`;
const redirectKey = "minimal-web.youtube.redirect";
const redirectDelay = 10000;

const homeFeed = [
  'ytd-browse[page-subtype="home"] ytd-rich-grid-renderer',
  "ytd-browse:not([page-subtype]) ytd-rich-grid-renderer",
  "ytm-browse ytm-rich-grid-renderer",
  "ytm-browse ytm-single-column-browse-results-renderer ytm-item-section-renderer",
];

const suggestedVideos = [
  "ytd-watch-next-secondary-results-renderer",
  "ytd-watch-flexy #related",
  "ytd-watch-grid #related",
  "ytm-watch .related-items",
  "ytm-watch ytm-watch-next-secondary-results-renderer",
  'ytm-watch ytm-item-section-renderer[data-content-type="related"]',
  "ytm-watch ytm-video-with-context-renderer:not(ytm-playlist-panel-renderer *)",
  "ytm-watch ytm-compact-video-renderer:not(ytm-playlist-panel-renderer *)",
  ".html5-video-player .ytp-videowall-still",
  ".html5-video-player .ytp-modern-videowall-still",
  ".html5-video-player .ytp-ce-video",
];

// Match individual discovery cards and shelves. A Short deliberately opened
// by URL and items in a watch queue or playlist still have a working player.
const shorts = [
  "ytd-reel-shelf-renderer",
  "ytm-reel-shelf-renderer",
  "ytm-shorts-lockup-view-model",
  "ytm-shorts-lockup-view-model-v2",
  "ytd-reel-item-renderer",
  "ytd-rich-shelf-renderer[is-shorts]",
  'ytd-rich-item-renderer:has(a[href^="/shorts/"])',
  'ytd-video-renderer:has(a[href^="/shorts/"])',
  'ytm-video-with-context-renderer:has(a[href^="/shorts/"])',
  'ytm-rich-item-renderer:has(a[href^="/shorts/"])',
  ':is(ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer, ytm-pivot-bar-item-renderer):has(a:is([href="/shorts"], [href="/shorts/"]))',
  // The expanded desktop guide can render a button-like link without href.
  ':is(ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer):has(a[title="Shorts" i], a[aria-label="Shorts" i])',
  'a:is([href="/shorts"], [href="/shorts/"])',
];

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
  if (!recommendations && !hideShorts && !redirect) return () => {};

  let lastURL;
  let waitingForLink = false;
  let timer;
  function update() {
    const { href, pathname, search, hash } = view.location;
    if (href !== lastURL) {
      lastURL = href;
      waitingForLink = redirect && pathname === "/" && !search && !hash;
      const hidden = [];
      if (recommendations && pathname === "/") hidden.push(...homeFeed);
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
  };
}
