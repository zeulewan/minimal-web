// SPDX-License-Identifier: MIT
const { before, test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const { rollup } = require("rollup");

let script;
before(async () => {
  const build = await rollup({ input: path.join(__dirname, "../content-scripts/src/index.js") });
  try {
    script = (await build.generate({ format: "iife" })).output[0].code;
  } finally {
    await build.close();
  }
});

const modernTabs = `<div role="tablist" id="tabs">
  <button role="tab" id="pinned" data-pinned-timeline="123" aria-selected="false">Following</button>
  <button role="tab" id="for-you" data-pinned-timeline="for-you" aria-selected="true">Para ti</button>
  <button role="tab" id="following" data-pinned-timeline="following" aria-selected="false">Siguiendo</button>
</div>`;
const legacyTabs = `<div data-testid="ScrollSnap-List" role="tablist" id="tabs">
  <div role="presentation"><a role="tab" href="/home?f=for_you" id="for-you" aria-selected="true">Para ti</a></div>
  <div role="presentation"><a role="tab" href="/i/lists/123" id="pinned" aria-selected="false">Following</a></div>
  <div role="presentation"><a role="tab" href="/home?f=live" id="following" aria-selected="false">Siguiendo</a></div>
</div>`;
const nav = `
  <a id="logo" aria-label="X" href="/home">X</a>
  <nav role="navigation" aria-label="Primary" id="nav">
    <a href="/home" data-testid="AppTabBar_Home_Link">Home</a>
    <a href="/explore">Explore</a>
    <a href="/notifications">Notifications</a>
  </nav>`;
const post = `<article id="post" data-testid="tweet" role="article" data-href="/alice/status/42">
  <div id="body" data-testid="tweetText">A post with a <a href="/home" id="body-link">Home link</a></div>
  <div role="group"><button id="share" aria-label="Share post">Share</button></div>
</article>`;
const draft = `<div role="dialog" id="dialog">
  <div role="textbox" data-testid="tweetTextarea_0" id="draft" contenteditable="true">Unsent draft</div>
  <button id="send" data-testid="tweetButton">Post</button>
</div>`;

// A previously saved desktop layout must not determine which feed a phone opens.
const saved = {
  followingTimeline: "off", hideForYouTimeline: "off", removeTimelineTabs: "off",
  hideCommunityTabs: "off", hidePinnedTabs: "off", sidebarLogo: "on",
  tweetButton: "on", exploreButton: "on", homeButton: "on", notificationsButton: "on",
};
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function start(t, { ipad = false, legacy = false, late = false, route = "/home", settings } = {}) {
  const header = route === "/home" ? (late ? "" : legacy ? legacyTabs : modernTabs)
    : '<button id="back" data-testid="app-bar-back" aria-label="Back">Back</button>';
  const body = legacy ? `
    <header role="banner">${nav}</header>
    <main role="main"><div data-testid="primaryColumn">
      <div id="header">${header}</div>${post}
    </div></main>
    <nav id="bottom" data-testid="BottomBar" role="navigation"><a href="/home">Home</a></nav>
    <a id="compose" href="/compose/post" data-testid="SideNav_NewTweet_Button">New post</a>` : `
    <div data-app-frame>
      <aside data-app-frame-nav>${nav}</aside>
      <main class="w-[var(--x-main-column-width)]">
        <header id="header" data-page-header>${header}</header>
        <ol><li data-index="0">${post}</li></ol>
      </main>
      <nav id="bottom" data-testid="BottomBar" role="navigation"><a href="/home">Home</a></nav>
      <a id="compose" href="/compose/post" data-testid="FloatingActionButton_Tweet_Button" aria-label="Post">New post</a>
    </div>`;
  const { window: w } = new JSDOM(`<body>${body}${draft}</body>`, {
    url: "https://x.com" + route, runScripts: "outside-only",
  });
  t.after(() => w.close());
  Object.defineProperties(w.navigator, {
    userAgent: { value: ipad ? "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Version/27.0 Safari/605.1.15"
      : "Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) Mobile/15E148 Safari/604.1" },
    platform: { value: ipad ? "MacIntel" : "iPhone" },
    maxTouchPoints: { value: 5 },
  });
  const get = id => w.document.getElementById(id);
  const clicks = [];
  w.document.addEventListener("click", event => {
    const tab = event.target.closest('[role="tab"]');
    if (!tab) return;
    event.preventDefault();
    clicks.push(tab.id);
    for (const item of get("tabs").querySelectorAll('[role="tab"]')) item.setAttribute("aria-selected", String(item === tab));
  });
  const values = { ...saved, ...settings };
  const listeners = [];
  w.chrome = {
    runtime: { getURL: file => "safari-web-extension://test/" + file },
    storage: {
      local: { get(keys, callback) { callback(Object.fromEntries(keys.filter(key => key in values).map(key => [key, values[key]]))); } },
      onChanged: { addListener(fn) { listeners.push(fn); } },
    },
  };
  async function change(fields) {
    Object.assign(values, fields);
    const updates = Object.fromEntries(Object.entries(fields).map(([key, newValue]) => [key, { newValue }]));
    await Promise.all(listeners.map(listener => listener(updates, "local")));
    await wait(0);
  }
  async function navigate(url, markup) {
    w.history.pushState(null, "", url);
    get("header").innerHTML = markup;
    w.dispatchEvent(new w.PopStateEvent("popstate"));
    await wait(135);
  }
  function visible(id) {
    const node = get(id);
    assert.ok(node?.isConnected, id + " still exists");
    for (let el = node; el; el = el.parentElement) {
      const css = w.getComputedStyle(el);
      if (el.hidden || css.display === "none" || css.visibility === "hidden") return false;
    }
    return true;
  }
  const original = [get("post"), get("body"), get("draft")];
  function preserved() {
    for (const node of original) assert.equal(get(node.id), node);
    for (const id of ["post", "body", "body-link", "share", "dialog", "draft", "send"]) assert.ok(visible(id), id);
    assert.equal(get("draft").textContent, "Unsent draft");
    assert.equal(get("body").textContent, "A post with a Home link");
  }
  w.eval(script);
  await wait(15);
  return { w, get, clicks, change, navigate, visible, preserved };
}

const homeControls = ["tabs", "for-you", "pinned", "following", "bottom", "compose", "nav", "logo"];
for (const [label, options] of [["iPhone", {}], ["iPad with desktop UA", { ipad: true, legacy: true }]]) {
  test(label + " selects the actual Following feed, hides Home controls and ignores saved desktop choices", async t => {
    const { get, clicks, change, visible, preserved } = await start(t, options);
    assert.deepEqual(clicks, ["following"]);
    assert.equal(get("following").getAttribute("aria-selected"), "true");
    for (const id of homeControls) assert.ok(!visible(id), id);
    preserved();
    await change({ ...saved, writerMode: "on" });
    for (const id of homeControls) assert.ok(!visible(id), id);
    assert.deepEqual(clicks, ["following"]);
    preserved();
  });
}

test("mobile X restores the original controls on either disable and reselects Following on enable", async t => {
  const { get, clicks, change, visible, preserved } = await start(t, { settings: { xEnabled: "off" } });
  for (const key of ["xEnabled", "extensionStatus"]) {
    await change({ [key]: "off" });
    for (const id of homeControls) assert.ok(visible(id), id);
    get("for-you").click();
    await wait(125);
    assert.equal(clicks.at(-1), "for-you");
    preserved();
    await change({ [key]: "on" });
    assert.equal(clicks.at(-1), "following");
    for (const id of homeControls) assert.ok(!visible(id), id);
    preserved();
  }
});

test("mobile X handles delayed and recycled Home tabs and returns from a post without duplicate clicks", async t => {
  const { get, clicks, navigate, visible, preserved } = await start(t, { late: true });
  assert.deepEqual(clicks, []);
  get("header").innerHTML = modernTabs;
  await wait(135);
  assert.deepEqual(clicks, ["following"]);
  get("pinned").click();
  await wait(160);
  assert.deepEqual(clicks, ["following", "pinned", "following"]);
  await navigate("/alice/status/42", '<button id="back" aria-label="Back">Back</button>');
  assert.ok(visible("back"));
  preserved();
  await navigate("/home", modernTabs);
  assert.deepEqual(clicks, ["following", "pinned", "following", "following"]);
  for (const id of homeControls) assert.ok(!visible(id), id);
  preserved();
});

test("a direct mobile post retains Back, the post, Share and an open draft", async t => {
  const { visible, preserved, clicks } = await start(t, { route: "/alice/status/42" });
  assert.ok(visible("back"));
  assert.deepEqual(clicks, []);
  preserved();
});

test("mobile X waits for a usable Following control without displaying the selected For You timeline", async t => {
  const { get, visible, clicks, preserved } = await start(t, { late: true });
  get("header").innerHTML = modernTabs;
  get("following").disabled = true;
  await wait(135);
  assert.deepEqual(clicks, []);
  assert.ok(!visible("post"), "For You content must stay hidden");
  assert.ok(visible("dialog") && visible("draft"));
  get("following").disabled = false;
  await wait(135);
  assert.deepEqual(clicks, ["following"]);
  preserved();
});

test("mobile Home conceals posts until a real Following tab appears, including when X replaces the strip", async t => {
  const { get, clicks, visible, navigate, preserved } = await start(t, { late: true });
  assert.ok(!visible("post"), "the initial feed has no confirmed selection");
  assert.ok(visible("draft"));
  get("header").innerHTML = modernTabs;
  await wait(135);
  assert.deepEqual(clicks, ["following"]);
  preserved();
  await navigate("/alice/status/42", '<button id="back" aria-label="Back">Back</button>');
  preserved();
  await navigate("/home", "");
  assert.ok(!visible("post"), "returning Home must wait for the new strip");
  get("header").innerHTML = modernTabs;
  await wait(135);
  preserved();
  get("tabs").remove();
  await wait(135);
  assert.ok(!visible("post"), "stale Following state cannot survive removal of its tab");
  get("header").innerHTML = '<div id="tabs" role="tablist"><button role="tab" aria-selected="true">Unknown</button></div>';
  await wait(135);
  assert.ok(!visible("post"));
  assert.deepEqual(clicks, ["following", "following"]);
  get("tabs").innerHTML = `
    <button role="tab" id="for-you" aria-selected="true">For you</button>
    <button role="tab" id="following" aria-selected="false">Following</button>`;
  await wait(135);
  assert.deepEqual(clicks, ["following", "following", "following"]);
  assert.ok(!visible("tabs"));
  preserved();
});

test("mobile X trusts aria-selected=false over stale data-state or aria-current markers", async t => {
  const { get, clicks, preserved } = await start(t, { late: true });
  for (const marker of ['data-state="active"', 'aria-current="page"']) {
    get("header").innerHTML = modernTabs.replace('id="following"', 'id="following" ' + marker);
    await wait(135);
    assert.equal(get("following").getAttribute("aria-selected"), "true", marker);
    assert.equal(get("for-you").getAttribute("aria-selected"), "false", marker);
    preserved();
  }
  assert.deepEqual(clicks, ["following", "following"]);
});

test("a pinned Following anchor works even with localized text and a list named Following", async t => {
  const { get, clicks, visible, preserved } = await start(t, { late: true });
  get("header").innerHTML = `<div id="tabs" role="tablist">
    <a role="tab" id="pinned" data-pinned-timeline="123" href="/i/lists/123">Following</a>
    <a role="tab" id="for-you" aria-selected="true" data-pinned-timeline="for-you" href="/home?f=for_you">Para ti</a>
    <a role="tab" id="following" aria-selected="false" data-pinned-timeline="following" href="/home?f=live">Siguiendo</a>
  </div>`;
  await wait(135);
  assert.deepEqual(clicks, ["following"]);
  assert.ok(!visible("tabs"));
  preserved();
});

test("mobile X retries the same tab after its first two clicks precede the page listener", async t => {
  const { w, get, clicks, visible, preserved } = await start(t, { late: true });
  const header = get("header");
  let missed = 0;
  function beforeReady(event) {
    if (event.target.id !== "following") return;
    event.preventDefault();
    event.stopPropagation();
    if (++missed === 2) {
      header.removeEventListener("click", beforeReady, true);
      header.append(w.document.createElement("span"));
    }
  }
  header.addEventListener("click", beforeReady, true);
  header.innerHTML = modernTabs;
  await wait(125);
  assert.ok(!visible("post"), "unconfirmed feed remains hidden");
  const deadline = Date.now() + 2500;
  while (!clicks.length && Date.now() < deadline) await wait(40);
  assert.equal(missed, 2);
  assert.deepEqual(clicks, ["following"]);
  assert.equal(get("following").getAttribute("aria-selected"), "true");
  preserved();
});

test("the mobile pencil stays hidden through remounts without affecting post or draft controls", async t => {
  const { w, get, visible, change, preserved, navigate } = await start(t);
  const wrapper = w.document.createElement("div");
  wrapper.className = "sticky pointer-events-none";
  w.document.querySelector("[data-app-frame]").appendChild(wrapper);
  function mount(label) {
    wrapper.innerHTML = `<button id="pencil" data-compose-fab type="button" aria-label="${label}" class="pointer-events-auto rounded-full"><svg data-icon="icon-new-chat" role="img"></svg></button>`;
  }
  mount("Post");
  get("send").setAttribute("aria-label", "Post");
  get("share").innerHTML = '<svg data-icon="icon-new-chat" role="img" id="share-icon"></svg>';
  assert.ok(!visible("pencil"));
  assert.ok(visible("share-icon"));
  preserved();
  await change({ xEnabled: "off" });
  assert.ok(visible("pencil"));
  await change({ xEnabled: "on" });
  assert.ok(!visible("pencil"));
  mount("Publicar");
  assert.ok(!visible("pencil"));
  await navigate("/alice/status/42", '<button id="back" aria-label="Back">Back</button>');
  assert.ok(!visible("pencil"));
  assert.ok(visible("back"));
  preserved();
  await change({ extensionStatus: "off" });
  assert.ok(visible("pencil"));
  await change({ extensionStatus: "on" });
  assert.ok(!visible("pencil"));
  preserved();
});

const videoPath = "/demo/status/123/video/1";
const videoViewer = `<div id="viewer" role="dialog" data-slot="xds-modal-surface">
  <div data-slot="xds-modal-scroller">
    <div id="stage" class="touch-none overflow-hidden h-full">
      <div class="aspect-video"><video id="video"></video></div>
      <button id="play" aria-hidden="true" aria-label="Play" class="absolute inset-0"></button>
      <div role="slider" aria-label="Seek"><span id="thumb"></span></div>
    </div>
    <section id="comments">Replies</section>
  </div>
</div>`;

async function openVideo(t, options) {
  const page = await start(t, { route: videoPath, ...options });
  const { w, get } = page;
  get("post").insertAdjacentHTML("beforeend", '<video id="inline"></video>');
  const mount = () => w.document.body.insertAdjacentHTML("beforeend", videoViewer);
  mount();

  // X receives bubbled events on the stage, including events from the overlay.
  function send(id, type, fields, blocked = false) {
    const target = get(id);
    const receiver = target.closest("#stage") || target;
    let received = false;
    const listen = () => { received = true; };
    receiver.addEventListener(type, listen);
    const event = Object.assign(new w.Event(type, { bubbles: true, cancelable: true }), fields);
    target.dispatchEvent(event);
    receiver.removeEventListener(type, listen);
    assert.equal(received, !blocked, `${id} ${type} reached the page`);
    if (!blocked || type === "wheel" || type.endsWith("move")) {
      assert.equal(event.defaultPrevented, blocked, `${id} ${type} canceled`);
    }
  }
  function swipe(id, kind, dx, dy, blocked = false) {
    const point = fraction => ({ clientX: 150 + dx * fraction, clientY: 300 + dy * fraction });
    function step(phase, fraction, suppress) {
      if (kind === "touch") {
        const changedTouches = [{ identifier: 17, ...point(fraction) }];
        send(id, phase, { touches: phase === "touchend" ? [] : changedTouches, changedTouches }, suppress);
      } else {
        send(id, phase, { pointerType: "touch", pointerId: 17, isPrimary: true, ...point(fraction) }, suppress);
      }
    }
    step(kind === "touch" ? "touchstart" : "pointerdown", 0, false);
    step(kind + "move", 0.5, blocked);
    step(kind + "move", 1, blocked);
    step(kind === "touch" ? "touchend" : "pointerup", 1, blocked);
  }
  return { ...page, mount, send, swipe };
}

test("mobile X stops vertical drags and wheel events from advancing the open video", async t => {
  const { swipe, send } = await openVideo(t);
  for (const id of ["video", "play", "stage"]) {
    for (const dy of [-130, 130]) {
      swipe(id, "touch", 6, dy, true);
      swipe(id, "pointer", 6, dy, true);
      send(id, "wheel", { deltaX: 2, deltaY: dy }, true);
    }
  }
});

test("mobile X leaves video seeking, taps, sliders and multi-touch usable", async t => {
  const { swipe, send } = await openVideo(t);
  for (const kind of ["touch", "pointer"]) {
    swipe("play", kind, 120, 8);
    swipe("play", kind, 1, 2);
    send("play", "click");
    swipe("thumb", kind, 2, 80);
  }
  send("play", "wheel", { deltaX: 100, deltaY: 3 });
  send("play", "wheel", { deltaX: 0, deltaY: 45, ctrlKey: true });
  const a = { identifier: 1, clientX: 90, clientY: 200 };
  const b = { identifier: 2, clientX: 160, clientY: 280 };
  const moved = { ...a, clientY: 100 };
  send("video", "touchstart", { touches: [a], changedTouches: [a] });
  send("video", "touchstart", { touches: [a, b], changedTouches: [b] });
  send("video", "touchmove", { touches: [moved, b], changedTouches: [moved] });
  send("video", "touchend", { touches: [], changedTouches: [moved, b] });
  const primary = { pointerType: "touch", isPrimary: true, pointerId: 1, clientX: 90, clientY: 200 };
  const second = { pointerType: "touch", isPrimary: false, pointerId: 2, clientX: 160, clientY: 280 };
  send("video", "pointerdown", primary);
  send("video", "pointerdown", second);
  send("video", "pointermove", { ...primary, clientY: 100 });
  send("video", "pointerup", second);
  send("video", "pointerup", { ...primary, clientY: 100 });
});

test("mobile X leaves scrolling outside the video stage alone across viewer close and reopen", async t => {
  const { get, swipe, send, navigate, mount, preserved } = await openVideo(t);
  for (const id of ["comments", "inline", "draft", "post"]) {
    swipe(id, "touch", 0, -100);
    swipe(id, "pointer", 0, 100);
    send(id, "wheel", { deltaX: 0, deltaY: 120 });
  }
  swipe("play", "touch", 0, 100, true);
  get("viewer").remove();
  await navigate("/demo/status/123", '<button id="back" aria-label="Back">Back</button>');
  swipe("inline", "touch", 0, 100);
  preserved();
  await navigate(videoPath, "");
  mount();
  swipe("play", "pointer", 0, -100, true);
  send("video", "wheel", { deltaX: 0, deltaY: -120 }, true);
});

test("iPad restores vertical video gestures when X or the extension is disabled", async t => {
  const { swipe, send, change } = await openVideo(t, { ipad: true });
  for (const key of ["xEnabled", "extensionStatus"]) {
    for (const value of ["off", "on"]) {
      await change({ [key]: value });
      const blocked = value === "on";
      swipe("play", "touch", 0, 120, blocked);
      swipe("video", "pointer", 0, -120, blocked);
      send("stage", "wheel", { deltaX: 0, deltaY: 120 }, blocked);
    }
  }
});

test("a reused Safari touch object cannot move the starting point of a video swipe", async t => {
  const { send } = await openVideo(t);
  const finger = { identifier: 42, clientX: 180, clientY: 540 };
  send("play", "touchstart", { touches: [finger], changedTouches: [finger] });
  finger.clientY = 106;
  send("play", "touchmove", { touches: [finger], changedTouches: [finger] }, true);
  send("play", "touchend", { touches: [], changedTouches: [finger] }, true);
  send("play", "click");
});

// Media events don't bubble. Observe them from the page's capture and target handlers.
function media(video) {
  Object.defineProperties(video, {
    duration: { value: 30 },
    ended: { get: () => video.currentTime === video.duration },
    paused: { value: true, writable: true },
  });
  video.pause = () => { video.paused = true; };
  return (type, time, expected) => {
    video.currentTime = time;
    if (type === "play") video.paused = false;
    if (type === "ended") video.paused = true;
    const received = [];
    const capture = () => received.push("capture");
    const target = () => received.push("target");
    const parent = video.parentElement;
    parent.addEventListener(type, capture, true);
    video.addEventListener(type, target);
    video.dispatchEvent(new video.ownerDocument.defaultView.Event(type));
    parent.removeEventListener(type, capture, true);
    video.removeEventListener(type, target);
    if (expected !== undefined) {
      assert.deepEqual(received, expected ? ["capture", "target"] : [], `${video.id} ${type} at ${time}s`);
    }
  };
}

test("mobile X blocks auto-next at the end of a video while preserving progress, replay and inline playback", async t => {
  const { get } = await openVideo(t);
  const selected = media(get("video"));
  selected("play", 0, true);
  selected("timeupdate", 15, true);
  selected("timeupdate", 30, false);
  selected("ended", 30, false);
  selected("timeupdate", 30, false);

  get("stage").insertAdjacentHTML("beforeend", '<div class="aspect-video"><video id="next"></video></div>');
  media(get("next"))("play", 0);
  assert.ok(get("next").paused, "the next slide must not start playing");

  const inline = media(get("inline"));
  inline("play", 0, true);
  assert.ok(!get("inline").paused);
  inline("timeupdate", 30, true);
  inline("ended", 30, true);
  get("play").click();
  selected("play", 0, true);
  assert.ok(!get("video").paused, "the selected video can be replayed");
  selected("timeupdate", 5, true);
});

test("mobile X also stops recommendations that reuse the finished video element", async t => {
  const { get } = await openVideo(t);
  const clip = get("video");
  const play = media(clip);
  clip.src = "/selected.mp4";
  play("play", 0, true);
  play("ended", 30, false);
  clip.src = "/next.mp4";
  play("play", 0, false);
  assert.ok(clip.paused);
  clip.src = "/selected.mp4";
  play("play", 0, true);
  assert.ok(!clip.paused);
});

test("mobile X releases auto-next protection on disable and scopes it to the open viewer", async t => {
  const { w, get, change, mount } = await openVideo(t);
  const selected = media(get("video"));
  const next = get("stage").appendChild(w.document.createElement("video"));
  const autoplay = media(next);
  for (const key of ["xEnabled", "extensionStatus"]) {
    selected("play", 0, true);
    selected("ended", 30, false);
    await change({ [key]: "off" });
    autoplay("play", 0, true);
    assert.ok(!next.paused);
    next.pause();
    selected("timeupdate", 30, true);
    selected("ended", 30, true);
    await change({ [key]: "on" });
  }
  selected("play", 0, true);
  selected("ended", 30, false);
  get("viewer").remove();
  mount();
  media(get("video"))("play", 0, true);
  assert.ok(!get("video").paused, "a new viewer starts normally");
});
