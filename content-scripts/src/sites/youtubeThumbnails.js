// SPDX-License-Identifier: MIT
import { videoId } from "./dearrow.js";

// Change only the artwork, keeping links, duration badges and queue buttons.
// Older mobile cards lack a thumbnail component and use the image directly.
const surface = [
  "ytd-thumbnail", "ytd-playlist-thumbnail", "ytm-thumbnail-cover",
  "yt-thumbnail-view-model", "ytm-thumbnail-view-model", ".ytThumbnailViewModelHost", "a#thumbnail",
  ".video-thumbnail-container-large", ".video-thumbnail-container-compact",
  ".yt-lockup-view-model__content-image", ".ytLockupViewModelContentImage",
].join(", ");
const image = `:is(${surface}) img, img.video-thumbnail-img, img:is([src*=".ytimg.com/vi/"], [src*=".ytimg.com/vi_webp/"]):not(.html5-video-player *)`;
const preview = `:is(${surface}) video, ytd-moving-thumbnail-renderer, ytd-video-preview, ytm-video-preview`;

// Hiding just an image can leave a full-width 16:9 gap. Collapse artwork
// only on cards with a second playable title link and no controls in the box.
const compact = [
  'ytm-media-item:has(.media-item-metadata > a[href] > h3.media-item-headline) > a.media-item-thumbnail-container[aria-hidden]',
  ':is(yt-lockup-view-model, ytm-lockup-view-model):has(h3 a[href], a.ytLockupMetadataViewModelTitle[href], a.yt-lockup-metadata-view-model__title[href]) :is(.ytLockupViewModelContentImage, .yt-lockup-view-model__content-image)',
  ':is(ytm-video-with-context-renderer, ytm-compact-video-renderer):has(a[href] .media-item-headline, .media-item-headline a[href], a[href] .compact-media-item-headline, .compact-media-item-headline a[href]) :is(.video-thumbnail-container-large, .video-thumbnail-container-compact)',
  ':is(ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer):has(a#video-title[href], a#video-title-link[href]) ytd-thumbnail',
].map(box => box + ':not(:has(button, [role="button"]))').join(",\n");

function identify(img, location) {
  const anchor = img.closest("a[href]");
  if (anchor) return videoId(anchor.href, location);
  // On some mobile and playlist cards the link is a sibling of the image.
  return img.src.match(/^https:\/\/i\d?\.ytimg\.com\/vi(?:_webp)?\/([\w-]{11})\//)?.[1];
}

// Pick one of YouTube's three video stills consistently for repeated cards,
// including when YouTube reuses an existing element while scrolling.
function still(id) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `https://i.ytimg.com/vi/${id}/hq${1 + hash % 3}.jpg`;
}

function randomStills(doc) {
  const view = doc.defaultView;
  const edits = new Map();
  const failed = new WeakMap();
  const visible = new WeakSet();
  let stopped = false;
  const viewport = view.IntersectionObserver && new view.IntersectionObserver(entries => {
    if (stopped) return;
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) {
        visible.add(target);
        viewport.unobserve(target);
        update(target);
      }
    }
  });

  function restore(img) {
    const edit = edits.get(img);
    if (!edit) return;
    img.removeEventListener("error", onError);
    edits.delete(img);
    // A renderer may already have replaced the old video. Never overwrite
    // its new image or its own responsive image candidates on cleanup.
    if (img.getAttribute("srcset") !== edit.url) return;
    if (edit.original === null) img.removeAttribute("srcset");
    else img.setAttribute("srcset", edit.original);
  }

  function onError(event) {
    const img = event.currentTarget;
    failed.set(img, edits.get(img).id);
    restore(img);
  }

  function update(img) {
    if (!img.isConnected || !img.matches(image)) {
      viewport?.unobserve(img);
      restore(img);
      return;
    }
    const id = identify(img, view.location);
    const edit = edits.get(img);
    if (edit && edit.id === id && img.getAttribute("srcset") === edit.url) return;
    restore(img);
    if (!id || failed.get(img) === id) return;
    if (viewport && !visible.has(img)) {
      viewport.observe(img);
      return;
    }
    const url = still(id);
    // A single 1x candidate takes precedence over src without mutating it.
    edits.set(img, { id, url, original: img.getAttribute("srcset") });
    img.addEventListener("error", onError);
    img.setAttribute("srcset", url);
  }

  // Restrict work to inserted, removed or recycled cards. Avoid rescanning
  // the whole page for player progress and unrelated live chat mutations.
  const observer = new view.MutationObserver(records => {
    const changed = new Set();
    function collect(node) {
      if (node.nodeType !== 1) return;
      if (node.localName === "img") changed.add(node);
      else for (const img of node.querySelectorAll("img")) changed.add(img);
    }
    for (const record of records) {
      if (record.type === "attributes") collect(record.target);
      else {
        record.removedNodes.forEach(collect);
        record.addedNodes.forEach(collect);
      }
    }
    changed.forEach(update);
  });
  doc.querySelectorAll(image).forEach(update);
  observer.observe(doc.documentElement, { subtree: true, childList: true, attributeFilter: ["src", "srcset", "href"] });

  return () => {
    stopped = true;
    observer.disconnect();
    viewport?.disconnect();
    for (const img of edits.keys()) restore(img);
  };
}

export default function applyThumbnails(settings, doc) {
  const mode = settings.youtubeThumbnails;
  if (mode === "random") return randomStills(doc);
  if (mode !== "hidden" && mode !== "grayscale") return () => {};
  const style = doc.createElement("style");
  style.id = "minimal-web-youtube-thumbnails";
  const rule = mode === "hidden" ? "display: none" : "filter: grayscale(1)";
  style.textContent = `${image}, ${preview} { ${rule} !important; }`;
  if (mode === "hidden") style.textContent += `\n${compact} { display: none !important; }`;
  (doc.head || doc.documentElement).appendChild(style);
  return () => style.remove();
}
