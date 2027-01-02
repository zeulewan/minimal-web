// SPDX-License-Identifier: MIT
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import applyCookieNotices from "../content-scripts/src/sites/cookieNotices.js";

function page(t, html = "", host = "news.example.org") {
  const { window } = new JSDOM(html, { url: "https://" + host + "/" });
  const doc = window.document;
  const get = selector => doc.querySelector(selector);
  const hidden = selector => window.getComputedStyle(get(selector)).display === "none";
  const clicks = [];
  doc.addEventListener("click", event => clicks.push(event.target));
  const stop = applyCookieNotices(doc);
  t.after(() => {
    stop();
    window.close();
  });
  return { doc, get, hidden, stop, clicks };
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

test("known consent notices hide together without a click, choice, or storage write", t => {
  const { doc, hidden, stop, clicks } = page(t, `
    <div id="onetrust-consent-sdk">
      <div id="onetrust-banner-sdk"><button>Allow all</button></div>
      <div class="onetrust-pc-dark-filter"></div><button id="ot-sdk-btn">Privacy settings</button>
    </div>
    <div id="CybotCookiebotDialog"><button>Alles ablehnen</button></div><div id="CybotCookiebotDialogBodyUnderlay"></div>
    <div id="didomi-host"><div class="didomi-popup-notice">Confidentialité</div><div class="didomi-popup-backdrop"></div></div>
    <div class="cky-consent-container"></div><button class="cky-btn-revisit">View cookies</button>
    <div class="cmplz-cookiebanner"></div><div id="iubenda-cs-banner"></div>
    <div class="osano-cm-dialog"></div><div class="cc-window cc-banner"></div>
  `);
  const selectors = ["#onetrust-banner-sdk", ".onetrust-pc-dark-filter", "#CybotCookiebotDialog", "#CybotCookiebotDialogBodyUnderlay",
    ".didomi-popup-notice", ".didomi-popup-backdrop", ".cky-consent-container", ".cmplz-cookiebanner",
    "#iubenda-cs-banner", ".osano-cm-dialog", ".cc-window"];
  for (const selector of selectors) assert.ok(hidden(selector), selector);
  for (const selector of ["#ot-sdk-btn", ".cky-btn-revisit", "#onetrust-consent-sdk", "#didomi-host"]) assert.ok(!hidden(selector), selector);
  assert.equal(doc.cookie, "");
  assert.equal(doc.defaultView.localStorage.length, 0);
  assert.deepEqual(clicks, []);
  stop();
  for (const selector of selectors) assert.ok(!hidden(selector), selector);
});

test("late notices and overlays unlock scrolling until removed or disabled", async t => {
  const { doc, get, hidden, stop } = page(t, '<body style="overflow-y:hidden!important"><main>Article</main></body>');
  assert.equal(doc.body.style.overflowY, "hidden");
  doc.body.insertAdjacentHTML("beforeend", '<div id="onetrust-banner-sdk" style="display:flex!important">Cookies</div>');
  await settle();
  assert.ok(hidden("#onetrust-banner-sdk"));
  assert.equal(doc.body.style.overflowY, "auto");
  doc.body.insertAdjacentHTML("beforeend", '<div class="onetrust-pc-dark-filter"></div>');
  await settle();
  assert.ok(hidden(".onetrust-pc-dark-filter"));
  get("#onetrust-banner-sdk").remove();
  await settle();
  assert.ok(!hidden(".onetrust-pc-dark-filter"));
  assert.equal(doc.body.style.overflowY, "hidden");
  doc.body.insertAdjacentHTML("beforeend", '<div id="cookie-banner" style="display:flex!important"><button>Agree</button></div>');
  await settle();
  assert.ok(hidden("#cookie-banner"));
  stop();
  assert.equal(get("#cookie-banner").style.display, "flex");
  assert.equal(get("#cookie-banner").style.getPropertyPriority("display"), "important");
  assert.equal(doc.body.style.overflowY, "hidden");
  assert.equal(doc.body.style.getPropertyPriority("overflow-y"), "important");
  doc.body.insertAdjacentHTML("beforeend", '<div id="CybotCookiebotDialog"></div>');
  await settle();
  assert.ok(!hidden("#CybotCookiebotDialog"));
});

test("generic dialogs need a cookie message and consent choices, including asynchronously populated prompts", async t => {
  const { get, hidden } = page(t, `
    <div role="dialog" id="late">We use cookies.</div>
    <div aria-modal="true" id="translated">Utilizamos cookies. <button>Aceptar todo</button></div>
    <div class="cookie-popup" id="named" aria-label="Cookie consent"><button>Reject all</button></div>
    <div id="article">We use cookies. <button>Accept</button></div>
    <div role="dialog" id="signin">Accept cookies to sign in <input type="password"><button>Accept</button></div>
    <div role="dialog" id="settings">Cookies <button>Accept</button><button>Save choices</button></div>
    <div role="dialog" id="subscribe">Subscribe now or accept cookies <button>Accept</button></div>
    <div role="dialog" id="other">New terms <button>Accept</button></div>
    <dialog open id="native">We use cookies. <button>Accept</button></dialog>
    <button class="cookie-notice" id="preferences">Cookie preferences</button>
    <div id="editor" role="dialog"><textarea>Cookies</textarea><button>Accept</button></div>
  `);
  for (const name of ["late", "article", "signin", "settings", "subscribe", "other", "native", "preferences", "editor"]) {
    assert.ok(!hidden("#" + name), name);
  }
  assert.ok(hidden("#translated"));
  assert.ok(hidden("#named"));
  get("#late").insertAdjacentHTML("beforeend", "<button>Accept all</button>");
  await settle();
  assert.ok(hidden("#late"));
  get("#late").innerHTML = "<input type='checkbox'>Cookie preferences";
  await settle();
  assert.ok(!hidden("#late"));
});

test("a separate modal retains its scroll lock and opening privacy controls restores their backdrop", async t => {
  const { doc, get, hidden, stop } = page(t, `
    <body style="overflow:hidden">
      <div id="onetrust-banner-sdk">Cookies</div><div class="onetrust-pc-dark-filter"></div>
      <div role="dialog" aria-modal="true" id="signin">Sign in</div>
      <div id="onetrust-pc-sdk" role="dialog" hidden>Privacy controls</div>
    </body>`);
  assert.ok(hidden("#onetrust-banner-sdk"));
  assert.ok(!hidden("#signin"));
  assert.notEqual(doc.body.style.overflowY, "auto");
  get("#signin").remove();
  await settle();
  assert.equal(doc.body.style.overflowY, "auto");
  get("#onetrust-pc-sdk").hidden = false;
  await settle();
  assert.ok(!hidden("#onetrust-pc-sdk"));
  assert.ok(!hidden(".onetrust-pc-dark-filter"));
  assert.notEqual(doc.body.style.overflowY, "auto");
  doc.body.style.overflowY = "scroll";
  stop();
  assert.equal(doc.body.style.overflowY, "scroll");
});

test("the Guardian keeps ownership of its own Sourcepoint and privacy controls", t => {
  const { hidden } = page(t, `
    <div id="sp_message_container_5">
      <iframe id="sp_message_iframe_5" title="The Guardian consent message" src="https://sourcepoint.theguardian.com/msg"></iframe>
    </div><div class="sp_veil"></div>
    <div role="dialog" id="privacy">Cookies <button>Accept all</button></div>`, "www.theguardian.com");
  for (const selector of ["#sp_message_container_5", ".sp_veil", "#privacy"]) assert.ok(!hidden(selector));
});

test("delayed class or style reveals, including a preloaded hidden settings form", async t => {
  const { doc, hidden, get } = page(t, `
    <style>.waiting { display:none }</style>
    <div id="CybotCookiebotDialog" class="waiting">
      <button>Accept all</button>
      <div class="waiting" id="options"><input type="checkbox"><button>Save choices</button></div>
    </div>
    <div id="didomi-notice" style="display:none"><button>Agree</button></div>
    <div id="delayed">We use cookies <button>Reject</button></div>
  `);
  get("#CybotCookiebotDialog").classList.remove("waiting");
  get("#didomi-notice").style.display = "block";
  get("#delayed").className = "cookie-banner";
  doc.body.style.overflow = "hidden";
  await settle();
  for (const selector of ["#CybotCookiebotDialog", "#didomi-notice", "#delayed"]) assert.ok(hidden(selector), selector);
  assert.equal(doc.body.style.overflowY, "auto");
  get("#options").classList.remove("waiting");
  await settle();
  assert.ok(!hidden("#CybotCookiebotDialog"), "expose interactive preferences");
});

test("unrelated live feed changes never rescan an existing dialog or the whole document", async t => {
  const { doc, get } = page(t, '<div role="dialog" id="chat">New message <button>Send</button></div><main></main>');
  const chat = get("#chat");
  const feed = get("main");
  let scans = 0;
  for (const root of [doc, chat]) {
    const query = root.querySelectorAll.bind(root);
    root.querySelectorAll = selector => { scans++; return query(selector); };
  }
  for (let n = 0; n < 30; n++) {
    const item = doc.createElement("article");
    item.textContent = "A post about cookies";
    feed.appendChild(item);
    item.className = "live-" + n;
    item.style.height = n + "px";
    await Promise.resolve();
  }
  await settle();
  assert.equal(scans, 0);
});

test("inline account panels stay usable when a late cookie banner locks the page", async t => {
  const { doc, get, hidden, stop } = page(t, '<body style="overflow:hidden"><section role="dialog" id="account"><input type="email"></section><main>Read</main></body>');
  doc.body.insertAdjacentHTML("beforeend", '<aside class="custom-CookieBanner-v2">We use cookies<button>Accept all</button></aside>');
  await settle();
  assert.ok(hidden("aside"));
  assert.ok(!hidden("#account"));
  assert.equal(doc.body.style.overflowY, "auto");
  get("#account").style.position = "fixed";
  await settle();
  assert.notEqual(doc.body.style.overflowY, "auto");
  stop();
  assert.ok(!hidden("aside"));
});
