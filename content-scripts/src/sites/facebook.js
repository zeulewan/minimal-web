// SPDX-License-Identifier: MIT
import { siteForHost, sites } from "../../../sites.js";
import addStyles, { removeStyles } from "../modules/utilities/addStyles.js";

// Apply these rules only on Home and Facebook's own feed views. In particular,
// a post containing a shared Reel is still a post, not a recommendation shelf.
const main = ':is(main, [role="main"])';
const cards = `${main} :is([role="article"], [data-pagelet^="FeedUnit_"], [aria-posinset], [data-virtualized])`;
const phone = '[data-type="vscroller"]:has([role="tablist"] [aria-selected="true"][aria-label^="feed" i])';
const mobileCard = `${phone} > [data-tracking-duration-id]`;
const preserve = [
  '[role="dialog"]', '[role="complementary"]', '[role="navigation"]', '[role="banner"]',
  '[data-pagelet*="Composer"]', '[data-pagelet*="Chat"]',
];
const protectedArea = `:not(${preserve.flatMap(s => [s, s + " *"]).join(", ")})` +
  ':not(:has([role="dialog"], [data-pagelet*="Composer"], [contenteditable="true"], textarea))';

// Some Home layouts expose only the link, with no labelled Stories tray.
// A shared URL is not a shelf marker. Never hide its containing feed card.
const storyLinks = ["", ...sites.facebook.hosts.map(host => `https://${host}`)]
  .flatMap(origin => ["/stories/create", "/stories/create/"].flatMap(path => [
    `a[href="${origin}${path}"]`, `a[href^="${origin}${path}?"]`,
  ]));
const storyControl = `:is([aria-label="Create story" i], ${storyLinks.join(", ")})` +
  ':not(nav *, article *, [role="article"] *, [data-pagelet^="FeedUnit_"] *, [aria-posinset] *, [data-virtualized] *, [data-ad-preview="message"] *)';

const shelves = {
  facebookStories: '[data-focus-target="stories_tray"], [data-pagelet="Stories"], [aria-label="Stories" i]',
  facebookReels: '[data-pagelet="Reels"], [aria-label="Reels" i], [aria-label="Reels and short videos" i]',
  facebookSuggestions: '[aria-label="People you may know" i], [aria-label="Suggested for you" i], [aria-label="Suggested groups" i], [aria-label="Suggested pages" i]',
};

function feedStyles(settings, plainHome) {
  const filters = [];
  if (settings.facebookSponsored === "on") {
    // A label on the ad disclosure, not free text inside an ordinary post.
    const sponsor = 'a[aria-label="Sponsored" i], [role="link"][aria-label="Sponsored" i]';
    filters.push(`${cards}:has(${sponsor})`, `${mobileCard}:has(${sponsor})`);
  }
  if (settings.facebookStories === "on") {
    filters.push(`${main} ${storyControl}`, `${phone} ${storyControl}`);
  }
  if (plainHome && settings.facebookHome === "hide") {
    filters.push(
      `${main} [role="feed"]`, cards, mobileCard,
      `${main} [data-dcm-id]:has([data-ad-preview="message"])`
    );
  }
  const markers = Object.entries(shelves)
    .filter(([key]) => settings[key] === "on")
    .map(([, selector]) => selector)
    .join(", ");
  if (markers) {
    filters.push(
      `${main} :is(${markers})`,
      `${cards}:has(${markers})`,
      `${phone} > :is(${markers})`,
      `${mobileCard}:has(${markers})`
    );
  }
  return filters.map(selector => selector + protectedArea).join(",\n");
}

const plainPaths = new Set(["/", "/home.php"]);
const feedParameters = new Set(["filter", "sk"]);
const redirectKey = "minimal-web.facebook.last-redirect";
const lastChoice = new WeakMap();

function redirectHome(choice) {
  if (choice !== "friends" && choice !== "recent") return;
  if (lastChoice.get(document) === choice) return;
  // Avoid taking over a sign-in, chat or draft, including one restored by Back.
  if (document.querySelector('input[type="password"], [role="dialog"]')) return;
  if (!document.querySelector('main, [role="main"], [data-type="vscroller"]')) return;
  const editors = document.querySelectorAll('textarea, [contenteditable="true"]');
  for (const editor of editors) {
    if (editor === document.activeElement || (editor.value ?? editor.textContent).trim()) return;
  }

  let target = choice === "friends" ? "/?filter=friends&sk=h_chr" : "/?sk=h_chr";
  const mobileScreen = document.querySelector('[data-type="vscroller"]');
  if (mobileScreen && !document.querySelector(phone)) return;
  if (window.location.hostname === "m.facebook.com" || mobileScreen) {
    // The phone client can ignore desktop query parameters. Only use a
    // destination that this version of Facebook exposes in its navigation.
    const path = choice === "friends" ? "/feeds/friends" : "/feeds";
    const link = document.querySelector(
      `:is(nav, [role="navigation"], [role="tablist"]) :is(a[href="${path}"], a[href="${path}/"], a[href="${target}"])`
    );
    if (!link || link.closest('[aria-disabled="true"], [disabled]')) return;
    target = link.getAttribute("href");
  }

  // One attempt per Home entry, even if a scroll or mutation follows.
  // A timestamp also breaks loops across reloads if Facebook rejects a route.
  lastChoice.set(document, choice);
  try {
    const now = Date.now();
    const previous = Number(window.sessionStorage.getItem(redirectKey));
    if (previous > now - 15000 && previous <= now) return;
    window.sessionStorage.setItem(redirectKey, String(now));
  } catch {
    return;
  }
  window.location.replace(target);
}

// Called by the shared content-script lifecycle on navigation, settings and
// DOM changes. No handlers or per-post mutations need cleanup.
export default function applyFacebook(settings = {}) {
  const url = new URL(window.location.href);
  const active = settings.extensionStatus !== "off" && settings.facebookEnabled !== "off" &&
    url.protocol === "https:" && siteForHost(url.hostname) === "facebook";
  const home = plainPaths.has(url.pathname) && !url.search && !url.hash;
  const feed = !url.hash && Array.from(url.searchParams.keys()).every(key => feedParameters.has(key)) &&
    (/^\/feeds(?:\/(friends|favorites|groups|pages))?\/?$/.test(url.pathname) ||
      (plainPaths.has(url.pathname) && ["h_chr", "h_nor"].includes(url.searchParams.get("sk"))));

  if (!active || !home) lastChoice.delete(document);
  const filters = active && (home || feed) && feedStyles(settings, home);
  if (filters) addStyles("facebook", `${filters} { display: none !important; }`);
  else removeStyles("facebook");
  if (active && home) redirectHome(settings.facebookHome);
}
