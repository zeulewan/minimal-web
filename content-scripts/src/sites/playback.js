// SPDX-License-Identifier: MIT
import { siteForHost } from "../../../sites.js";
import { defaultPreferences, mobileProtection } from "../../../storage-keys.js";
import { videoId } from "./dearrow.js";

const speeds = ["1", "1.25", "1.5", "1.75", "2", "2.5", "3", "4"];
const mainVideo = "#movie_player video.html5-main-video, #player video.html5-main-video";
const excluded = [
  ".ad-showing", ".ad-interrupting", ".ytp-live", "[is-live]", "[hidden]",
  "ytd-video-preview", "ytm-video-preview", "#video-preview", "#inline-preview-player",
].join(", ");

function validSegment(segment, duration) {
  if (!Array.isArray(segment) || segment.length !== 3 || !segment.every(Number.isFinite)) return false;
  const [start, end, recorded] = segment;
  return start >= 0 && end > start && end <= duration && end - start < duration &&
    (recorded === 0 || (recorded > 0 && Math.abs(recorded - duration) <= 1));
}

export default function applyPlayback(settings, doc = document) {
  const view = doc.defaultView;
  // A saved desktop speed must not override the mobile player's own controls.
  const speed = !mobileProtection(view.navigator) && speeds.includes(settings.youtubeSpeed) ? Number(settings.youtubeSpeed) : null;
  const sponsors = (settings.youtubeSponsorBlock ?? defaultPreferences.youtubeSponsorBlock) === "on";
  if ((!speed && !sponsors) || settings.extensionStatus === "off" || settings.youtubeEnabled === "off" ||
      siteForHost(view.location.hostname) !== "youtube") return () => {};

  let current, undo, timer, navigating;
  function watchId(video) {
    const { location } = view;
    if (navigating || location.pathname !== "/watch" || !video.isConnected || !video.matches(mainVideo) ||
        video.closest(excluded) || !Number.isFinite(video.duration) || video.duration <= 0) return;
    const id = videoId(location.href, location);
    const displayed = video.closest("[video-id]")?.getAttribute("video-id");
    if (id && (!displayed || displayed === id)) return id;
  }

  function dismiss() {
    view.clearTimeout(timer);
    undo?.remove();
    undo = null;
  }

  function reset() {
    dismiss();
    // Never revert a manual choice or write to a different video after navigation.
    if (current?.changed && current.video.playbackRate === speed &&
        current.source === current.video.currentSrc && watchId(current.video) === current.id) {
      current.video.playbackRate = current.previous;
    }
    current = null;
  }

  function beforeNavigation() {
    reset();
    navigating = true;
  }

  function afterNavigation() {
    navigating = false;
    update();
  }

  function skip(state) {
    const { video, id, source, segments } = state;
    if (current !== state || !segments?.length || video.paused || video.ended || video.seeking ||
        source !== video.currentSrc || id !== watchId(video)) return;
    const time = video.currentTime;
    const index = segments.findIndex(part => validSegment(part, video.duration) && time >= part[0] && time < part[1]);
    if (index < 0) return;
    // Consume the skip so Undo and rewinding can replay this sponsor normally.
    const [[start, end]] = segments.splice(index, 1);
    video.currentTime = end;
    dismiss();
    undo = doc.createElement("button");
    undo.type = "button";
    undo.textContent = "Sponsor skipped · Undo";
    undo.style.cssText = "position:absolute;left:12px;bottom:64px;z-index:1000;padding:10px 14px;border:0;border-radius:8px;background:#171717;color:white;font:14px sans-serif;cursor:pointer";
    undo.addEventListener("click", event => {
      event.stopPropagation();
      if (event.currentTarget !== undo) return;
      dismiss();
      if (state === current && source === video.currentSrc && id === watchId(video)) video.currentTime = start;
    });
    video.closest("#movie_player, #player").append(undo);
    timer = view.setTimeout(dismiss, 6000);
  }

  function update(event) {
    const video = event ? event.target : doc.querySelector(mainVideo);
    if (video?.tagName !== "VIDEO" || video.paused || video.ended) return;
    const id = watchId(video);
    if (!id) {
      if (video === current?.video) dismiss();
      return;
    }
    if (current?.id !== id || current.video !== video || current.source !== video.currentSrc) {
      dismiss();
      const state = { id, video, source: video.currentSrc, previous: video.playbackRate };
      current = state;
      // Set this once per video. YouTube's speed menu remains authoritative afterwards.
      if (speed && state.previous !== speed) {
        video.playbackRate = speed;
        state.changed = true;
      }
      if (!sponsors) return;
      try {
        chrome.runtime.sendMessage({ type: "minimal-web:sponsors", videoId: id }, response => {
          if (chrome.runtime.lastError || current !== state || !Array.isArray(response)) return;
          state.segments = response.filter(part => validSegment(part, video.duration));
          skip(state);
        });
      } catch {
        // The extension can be reloaded while this tab is open. Keep normal playback.
      }
    }
    if (sponsors) skip(current);
  }

  // Media events do not bubble. Capture also handles a player added or reused by YouTube.
  const events = ["playing", "timeupdate"];
  for (const name of events) doc.addEventListener(name, update, true);
  doc.addEventListener("yt-navigate-start", beforeNavigation);
  doc.addEventListener("yt-navigate-finish", afterNavigation);
  view.addEventListener("popstate", reset);
  update();
  return () => {
    for (const name of events) doc.removeEventListener(name, update, true);
    doc.removeEventListener("yt-navigate-start", beforeNavigation);
    doc.removeEventListener("yt-navigate-finish", afterNavigation);
    view.removeEventListener("popstate", reset);
    reset();
  };
}
