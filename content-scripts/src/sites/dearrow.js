// SPDX-License-Identifier: MIT
import { siteForHost } from "../../../sites.js";

const watchTitle = [
  "ytd-watch-metadata h1", "ytd-video-primary-info-renderer h1",
  "ytm-slim-video-metadata-section-renderer h2", "ytm-video-primary-info-renderer h2",
  "ytm-slim-video-metadata-section-renderer .slim-video-information-title",
].join(", ");
const card = [
  "ytd-rich-item-renderer", "ytd-video-renderer", "ytd-grid-video-renderer",
  "ytd-compact-video-renderer", "ytd-playlist-video-renderer", "ytd-playlist-panel-video-renderer",
  "ytm-video-with-context-renderer", "ytm-compact-video-renderer", "ytm-playlist-video-renderer",
  "ytm-playlist-panel-video-renderer", "ytm-rich-item-renderer",
  "yt-lockup-view-model", "ytm-lockup-view-model",
].join(", ");
const videoLink = 'a[href*="/watch?"], a[href*="/live/"], a[href*="/shorts/"]';
const titleSelector = [
  "a#video-title-link", "#video-title", "a.yt-lockup-metadata-view-model__title",
  "a.ytLockupMetadataViewModelTitle", ".yt-lockup-metadata-view-model__title a",
  ".ytLockupMetadataViewModelTitle a", ".media-item-headline", ".compact-media-item-headline",
  watchTitle,
].join(", ");

export function videoId(href, location) {
  if (!href) return null;
  try {
    const url = new URL(href, location.href);
    if (url.protocol !== "https:" || siteForHost(url.hostname) !== "youtube") return null;
    const id = url.pathname === "/watch" ? url.searchParams.get("v") : url.pathname.match(/^\/(?:live|shorts)\/([^/]+)\/?$/)?.[1];
    return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function cleanTitle(text) {
  // Preserve mixed case, numbers, non-Latin text and common abbreviations.
  return text.replace(/[!?]{2,}/g, marks => marks.includes("?") ? "?" : "!")
    .replace(/(^|[^\p{L}\p{N}_])([A-Z]{2,})(?=$|[^\p{L}\p{N}_])/gu, (match, prefix, word, offset, full) => {
      if (/^(NASA|NATO|HDMI|HTML|HTTP|JSON|OLED|ASMR|LEGO|UEFA|FIFA|ADHD|DIY)$/.test(word)) return match;
      if (word.length <= 3 && !/^(AN|AND|ARE|AT|BUT|CAN|DID|DO|FOR|HOW|IN|IS|IT|MY|NO|NOT|OF|ON|OR|SO|THE|TO|WAS|WE|WHO|WHY|YOU)$/.test(word)) return match;
      const first = !/\p{L}/u.test(full.slice(0, offset));
      return prefix + (first ? word[0] : word[0].toLowerCase()) + word.slice(1).toLowerCase();
    });
}

function identify(node, location) {
  if (node.closest(watchTitle)) {
    const id = videoId(location.href, location);
    const current = node.closest("[video-id]")?.getAttribute("video-id");
    return current && id !== current ? null : id;
  }
  const link = node.closest("a[href]") || node.querySelector(videoLink) || node.closest(card)?.querySelector(videoLink);
  return videoId(link?.href, location);
}

// Edit only the title's text nodes. YouTube retains its links, inline search
// highlights, event handlers and badges, including when a card is recycled.
function replaceTitle(root, id, replacement) {
  const text = [];
  const walker = root.ownerDocument.createTreeWalker(root, 4); // SHOW_TEXT
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const ignored = node.parentElement.closest("svg, yt-icon, button, [role=button], [aria-hidden=true], [contenteditable]:not([contenteditable=false])");
    if (ignored && root.contains(ignored)) continue;
    // Include spaces between highlighted search matches, but don't put a new
    // title inside an empty indentation node outside the actual text span.
    if (text.length || node.data.trim()) text.push(node);
  }
  const original = text.map(node => node.data).join("").trim();
  const next = replacement ?? cleanTitle(original);
  if (!original || !next || original === next) return;
  const edits = [];
  function change(node, attr, before, after) {
    const write = value => attr ? node.setAttribute(attr, value) : (node.data = value);
    const unchanged = () => (attr ? node.getAttribute(attr) : node.data) === after;
    write(after);
    edits.push({ unchanged, undo: () => { if (unchanged()) write(before); } });
  }
  text.forEach((node, i) => change(node, null, node.data, i === 0 ? next : ""));
  const link = root.closest("a[href]") || root.querySelector(videoLink);
  for (const node of new Set([root, link])) {
    for (const attr of ["title", "aria-label"]) {
      const value = node?.getAttribute(attr);
      if (value?.startsWith(original)) change(node, attr, value, next + value.slice(original.length));
    }
  }
  return {
    id,
    intact: () => text.every(node => root.contains(node)) && edits.every(edit => edit.unchanged()),
    restore: () => edits.forEach(edit => edit.undo()),
  };
}

function offlineTitles(ids) {
  const message = { type: "minimal-web:dearrow", ids };
  // Chromium, Firefox and Safari all support runtime messaging. No browsing
  // data leaves the device, even when the offline index has no title.
  if (!globalThis.chrome?.runtime?.sendMessage) return globalThis.browser.runtime.sendMessage(message);
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, titles => {
      if (chrome.runtime.lastError || !titles) reject(new Error("Offline title index unavailable"));
      else resolve(titles);
    });
  });
}

export default function applyTitles(settings, doc = document) {
  const mode = settings.youtubeTitles;
  if ((mode !== "clean" && mode !== "dearrow") || settings.extensionStatus === "off" ||
      settings.youtubeEnabled === "off" || siteForHost(doc.defaultView.location.hostname) !== "youtube") return () => {};
  const view = doc.defaultView;

  const changed = new Map();
  const cache = new Map();
  let stopped = false, busy = false, warned = false, timer, lastURL;

  async function load(ids) {
    busy = true;
    try {
      const titles = await offlineTitles(ids);
      if (stopped) return;
      for (const id of ids) cache.set(id, typeof titles[id] === "string" ? titles[id] : null);
    } catch {
      if (stopped) return;
      // A suspended background page can drop a reply. Don't retry the same
      // cards in a loop, or disable all future lookups in this tab.
      for (const id of ids) cache.set(id, null);
      if (!warned) console.warn("Minimal Web: offline title lookup failed. Keeping original titles.");
      warned = true;
    } finally {
      busy = false;
      if (!stopped) schedule();
    }
  }

  function scan() {
    timer = undefined;
    if (stopped) return;
    lastURL = view.location.href;
    const active = new Set();
    const pending = new Set();
    const targets = new Map();
    for (const node of doc.querySelectorAll(titleSelector)) {
      // Prefer #video-title inside #video-title-link. Adjacent text, badges
      // and controls belong to the card, not the video title.
      if (node.querySelector(titleSelector) || node.closest("[contenteditable]:not([contenteditable=false])")) continue;
      const id = identify(node, view.location);
      if (!id) continue;
      targets.set(node, id);
      active.add(id);
    }
    for (const [node, edit] of changed) {
      if (targets.get(node) !== edit.id || edit.dirty || !edit.intact()) {
        edit.restore();
        changed.delete(node);
      }
    }
    for (const [node, id] of targets) {
      if (changed.has(node)) continue;
      if (mode === "dearrow" && !cache.get(id)) {
        if (!cache.has(id) && pending.size < 64) pending.add(id);
        continue;
      }
      const edit = replaceTitle(node, id, cache.get(id));
      if (edit) changed.set(node, edit);
    }
    for (const id of cache.keys()) if (!active.has(id)) cache.delete(id);
    observer.takeRecords(); // Ignore our own synchronous title edits.
    if (pending.size && !busy) load([...pending]);
  }

  function schedule() {
    if (!stopped && timer === undefined) timer = view.setTimeout(scan, 50);
  }
  function affectsTitle(record) {
    const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
    const title = target?.closest(titleSelector);
    if (title) {
      // New text can be appended while all the existing edits remain intact.
      // Re-read the original title before applying it again.
      const edit = changed.get(title) || changed.get(title.querySelector(titleSelector));
      if (edit) edit.dirty = true;
      return true;
    }
    if (record.type === "attributes") {
      return record.attributeName === "video-id" ||
        (record.attributeName === "href" && (target.closest(card) || target.querySelector(titleSelector)));
    }
    if (record.type !== "childList") return false;
    for (const node of [...record.addedNodes, ...record.removedNodes]) {
      if (node.nodeType !== 1) continue;
      if (changed.has(node) || node.matches(titleSelector) || node.querySelector(titleSelector)) return true;
      if (target?.closest(card) && (node.matches(videoLink) || node.querySelector(videoLink))) return true;
    }
    return false;
  }
  const observer = new view.MutationObserver(records => {
    // Mobile SPA navigation may not emit yt-navigate-finish.
    if (lastURL !== view.location.href) schedule();
    for (const record of records) if (affectsTitle(record)) schedule();
  });
  observer.observe(doc.documentElement, {
    subtree: true, childList: true, characterData: true, attributeFilter: ["href", "video-id", "title", "aria-label"],
  });
  doc.addEventListener("yt-navigate-finish", schedule);
  view.addEventListener("popstate", schedule);
  scan();

  return () => {
    stopped = true;
    observer.disconnect();
    view.clearTimeout(timer);
    doc.removeEventListener("yt-navigate-finish", schedule);
    view.removeEventListener("popstate", schedule);
    for (const edit of changed.values()) edit.restore();
    changed.clear();
    cache.clear();
  };
}
