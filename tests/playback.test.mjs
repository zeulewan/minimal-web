import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import applyPlayback from "../content-scripts/src/sites/playback.js";

const first = "abcdefghi_1", second = "Z-123456789";
const defaults = { youtubeSponsorBlock: "on", youtubeSpeed: "1.5" };
function page(t, url = "https://www.youtube.com/watch?v=" + first) {
  const { window } = new JSDOM('<div id="movie_player"><video class="html5-main-video"></video></div>', { url });
  const doc = window.document;
  const player = doc.getElementById("movie_player");
  function prepare(node) {
    Object.defineProperties(node, {
      duration: { value: 120, writable: true }, paused: { value: false, writable: true },
      currentSrc: { value: "blob:video", writable: true }, seeking: { value: false, writable: true },
    });
    return node;
  }
  const video = prepare(player.querySelector("video"));
  const requests = [];
  const original = globalThis.chrome;
  globalThis.chrome = { runtime: { sendMessage(message, reply) { requests.push({ message, reply }); } } };
  let stop;
  t.after(() => {
    stop?.();
    if (original === undefined) delete globalThis.chrome;
    else globalThis.chrome = original;
    window.close();
  });
  return {
    window, doc, player, video, prepare, requests,
    start(settings = defaults) { stop?.(); return stop = applyPlayback(settings, doc); },
    tick(node = video, name = "timeupdate") { node.dispatchEvent(new window.Event(name)); },
    navigate(id) { window.history.pushState({}, "", "/watch?v=" + id); },
  };
}

test("desktop speed is opt-in, validates rates and respects the site and master switches", t => {
  const { video, start, tick, requests } = page(t);
  for (const settings of [{}, { youtubeSpeed: "default" }, { youtubeSpeed: "5" }, { youtubeSpeed: "0.25" },
    { ...defaults, extensionStatus: "off" }, { ...defaults, youtubeEnabled: "off" }]) {
    start({ youtubeSponsorBlock: "off", ...settings });
    tick();
    assert.equal(video.playbackRate, 1);
  }
  for (const speed of ["1", "1.25", "1.5", "1.75", "2", "2.5", "3", "4"]) {
    video.playbackRate = 1.1;
    const stop = start({ youtubeSpeed: speed, youtubeSponsorBlock: "off" });
    assert.equal(video.playbackRate, Number(speed));
    tick();
    stop();
    assert.equal(video.playbackRate, 1.1);
  }
  assert.deepEqual(requests, []);
});

test("a manual speed override survives playback, sponsor checks and teardown", t => {
  const { video, start, tick, requests } = page(t);
  const stop = start();
  assert.equal(video.playbackRate, 1.5);
  video.playbackRate = 1.75;
  tick();
  tick(video, "playing");
  assert.equal(requests.length, 1);
  assert.equal(video.playbackRate, 1.75);
  stop();
  tick();
  assert.equal(video.playbackRate, 1.75);
});

test("reject non-watch pages, invalid IDs and unsupported origins", t => {
  for (const url of ["https://example.org/watch?v=" + first, "https://www.youtube.com/live/" + first,
    "https://m.youtube.com/shorts/" + first, "https://youtube.com/results?v=" + first,
    "https://www.youtube.com/watch?v=short", "https://www.youtube.com/watch?v=abcdefghij!",
    "http://youtube.com/watch?v=" + first]) {
    const { start, requests, video, tick } = page(t, url);
    start();
    tick();
    assert.equal(requests.length, 0, url);
    assert.equal(video.playbackRate, 1);
  }
});

test("ads, previews, inactive playback and live streams do not trigger a lookup or a speed change", t => {
  const { player, video, start, requests, tick } = page(t);
  player.className = "ad-showing";
  start();
  for (const cls of ["ad-showing", "ad-interrupting", "ytp-live"]) {
    player.className = cls;
    tick();
  }
  player.className = "";
  player.setAttribute("video-id", second);
  tick();
  player.removeAttribute("video-id");
  player.id = "video-preview";
  tick();
  player.id = "movie_player";
  video.paused = true;
  tick();
  video.paused = false;
  for (const duration of [0, Infinity, NaN]) {
    video.duration = duration;
    tick();
  }
  assert.equal(video.playbackRate, 1);
  assert.equal(requests.length, 0);
  video.duration = 120;
  tick(video, "playing");
  assert.equal(video.playbackRate, 1.5);
  assert.deepEqual(requests[0].message, { type: "minimal-web:sponsors", videoId: first });
});

test("mobile late players work, unrelated media is ignored and SponsorBlock alone leaves speed unchanged", t => {
  const { player, doc, video, tick, requests, start } = page(t, "https://m.youtube.com/watch?v=" + first + "&t=9");
  player.remove();
  start({ youtubeSponsorBlock: "on" });
  player.id = "player";
  doc.body.append(video);
  tick();
  assert.equal(requests.length, 0);
  player.append(video);
  doc.body.append(player);
  tick(video, "playing");
  assert.equal(requests.length, 1);
  assert.equal(video.playbackRate, 1);
});

test("skip only valid matching segments, offer undo once, allow rewinds, and remove the control", t => {
  const { video, start, player, requests, tick } = page(t);
  const stop = start();
  video.currentTime = 10;
  requests[0].reply([[10, 20, 119.8], [45, 55, 0]]);
  assert.equal(video.currentTime, 20);
  const undo = player.querySelector("button");
  assert.match(undo.textContent, /Undo/);
  undo.click();
  assert.equal(video.currentTime, 10);
  tick();
  assert.equal(video.currentTime, 10);
  assert.ok(!player.querySelector("button"));
  video.currentTime = 48;
  tick();
  assert.equal(video.currentTime, 55);
  assert.ok(player.querySelector("button"));
  stop();
  assert.ok(!player.querySelector("button"));
});

test("bad response data, out-of-range, malformed and stale duration segments are ignored", t => {
  const { start, requests, video, tick, player } = page(t);
  start();
  video.currentTime = 11;
  requests[0].reply([null, 4, {}, [1, 13], [0, 120, 0], [-1, 12, 0], [20, 12, 0], [1, 150, 0],
    [1, "15", 0], [1, Infinity, 0], [1, 12, NaN], [1, 20, 140], [1, 12, -1], [20, 30, 120]]);
  tick();
  assert.equal(video.currentTime, 11);
  video.currentTime = 21;
  video.duration = 160;
  tick();
  assert.equal(video.currentTime, 21);
  assert.ok(!player.querySelector("button"));
});

test("pending requests cannot affect a replacement player, navigated SPA tab or unloaded extension", t => {
  const { start, doc, navigate, player, video, requests, tick, prepare } = page(t);
  const stop = start();
  video.currentTime = 11;
  navigate(second);
  requests[0].reply([[10, 14, 120]]);
  assert.equal(video.currentTime, 11);
  tick();
  assert.equal(requests[1].message.videoId, second);
  const replacement = prepare(video.cloneNode());
  player.replaceChildren(replacement);
  replacement.currentTime = 11;
  requests[1].reply([[10, 14, 0]]);
  assert.equal(video.currentTime, 11);
  tick(replacement, "playing");
  replacement.currentSrc = "blob:replacement";
  requests[2].reply([[10, 14, 0]]);
  assert.equal(replacement.currentTime, 11);
  tick(replacement);
  stop();
  requests[3].reply([[10, 14, 0]]);
  assert.equal(replacement.currentTime, 11);
  assert.ok(!doc.querySelector("button"));
});

test("ads, pause and seeking suspend skips with an outstanding response", t => {
  const { start, player, video, requests, tick } = page(t);
  start();
  video.currentTime = 11;
  player.className = "ad-showing";
  requests[0].reply([[10, 14, 0]]);
  assert.equal(video.currentTime, 11);
  player.className = "";
  video.paused = true;
  tick();
  assert.equal(video.currentTime, 11);
  video.paused = false;
  video.seeking = true;
  tick();
  assert.equal(video.currentTime, 11);
  video.seeking = false;
  tick();
  assert.equal(video.currentTime, 14);
});

test("runtime errors leave playback usable and do not repeatedly request the same video", t => {
  const { video, requests, tick, start } = page(t);
  start();
  chrome.runtime.lastError = { message: "unavailable" };
  requests[0].reply([[0, 10, 120]]);
  assert.equal(video.currentTime, 0);
  tick();
  assert.equal(requests.length, 1);
  chrome.runtime.sendMessage = () => { throw Error("disconnected"); };
  assert.doesNotThrow(() => start());
  assert.equal(video.currentTime, 0);
});

test("SPA navigation drops old replies and avoids duplicate requests while the watch URL is changing", t => {
  const { start, requests, tick, video, navigate, doc, window } = page(t);
  start();
  video.currentTime = 12;
  doc.dispatchEvent(new window.Event("yt-navigate-start"));
  requests[0].reply([[10, 20, 120]]);
  tick();
  assert.equal(video.currentTime, 12);
  assert.equal(requests.length, 1);
  navigate(second);
  doc.dispatchEvent(new window.Event("yt-navigate-finish"));
  assert.equal(requests[1].message.videoId, second);
  assert.equal(video.playbackRate, 1.5);
  requests[1].reply([[10, 20, 120]]);
  assert.equal(video.currentTime, 20);
  doc.dispatchEvent(new window.Event("yt-navigate-start"));
  assert.ok(!doc.querySelector("button"));
});

test("Undo expires after six seconds and cannot seek through a detached button", t => {
  const { start, video, window, player, requests } = page(t);
  const schedule = t.mock.method(window, "setTimeout");
  start();
  video.currentTime = 10;
  requests[0].reply([[10, 20, 0]]);
  const button = player.querySelector("button");
  const [expire, delay] = schedule.mock.calls.at(-1).arguments;
  assert.equal(delay, 6000);
  expire();
  assert.equal(player.querySelector("button"), null);
  button.click();
  assert.equal(video.currentTime, 20);
});

test("a missing SponsorBlock setting uses the shared default, and explicit off stops requests", t => {
  const { video, requests, start, tick } = page(t);
  start({});
  assert.equal(requests.length, 1);
  video.currentTime = 10;
  requests[0].reply([[10, 20, 120]]);
  assert.equal(video.currentTime, 20);
  start({ youtubeSponsorBlock: "off" });
  video.currentTime = 10;
  tick();
  assert.equal(requests.length, 1);
  assert.equal(video.currentTime, 10);
});

for (const [name, userAgent, platform, maxTouchPoints] of [
  ["iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)", "iPhone", 5],
  ["Android", "Mozilla/5.0 (Android 15; Mobile)", "Linux", 5],
  ["iPad in desktop mode", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel", 5],
]) {
  test(name + " ignores stored speed and keeps sponsor skips independent", t => {
    const { start, window, video, requests, tick, navigate } = page(t);
    Object.defineProperties(window.navigator, {
      userAgent: { value: userAgent }, platform: { value: platform }, maxTouchPoints: { value: maxTouchPoints },
    });
    video.playbackRate = 1.25;
    const stop = start({ youtubeSpeed: "4", youtubeSponsorBlock: "on" });
    assert.equal(video.playbackRate, 1.25);
    assert.equal(requests.length, 1);
    video.currentTime = 10;
    requests[0].reply([[10, 20, 120]]);
    assert.equal(video.currentTime, 20);
    video.playbackRate = 1.75;
    navigate(second);
    tick();
    assert.equal(video.playbackRate, 1.75);
    stop();
    assert.equal(video.playbackRate, 1.75);
    start({ youtubeSpeed: "2", youtubeSponsorBlock: "off" });
    tick();
    assert.equal(requests.length, 2);
    assert.equal(video.playbackRate, 1.75);
  });
}

test("Firefox playback with no stored preference never asks for sponsors until enabled", t => {
  const { requests, start, tick, video } = page(t);
  const original = globalThis.browser;
  t.after(() => {
    if (original === undefined) delete globalThis.browser;
    else globalThis.browser = original;
  });
  globalThis.browser = { runtime: { getURL: () => "moz-extension://test/" } };
  start({ youtubeSpeed: "4" });
  tick();
  assert.equal(video.playbackRate, 4);
  assert.deepEqual(requests, []);
  start({ youtubeSponsorBlock: "on" });
  assert.equal(requests.length, 1);
});
