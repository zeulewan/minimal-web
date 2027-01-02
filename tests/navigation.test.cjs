const { test, before, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");

let api, dom;
before(async () => { api = await require("./runtime.cjs")(); });
beforeEach(() => {
  dom = new JSDOM("", { url: "https://x.com/home" });
  global.window = dom.window;
  global.document = window.document;
});
afterEach(() => dom.window.close());

const get = selector => document.querySelector(selector);
const hidden = element => window.getComputedStyle(element).display === "none";
const rail = nav => `<aside data-app-frame-nav>
  <div><a href="/home" aria-label="X"></a>
    <div data-rail-overflow>
      <nav aria-label="Primary">${nav}</nav>
      <div><a href="/compose/post">Post</a></div>
    </div>
    <div class="mt-auto"><button aria-label="Account menu"></button></div>
  </div>
</aside>`;

test("rail settings target only their own navigation item without test IDs", () => {
  const routes = {
    homeButton: "/home", exploreButton: "/explore", notificationsButton: "/notifications",
    followingButton: "/i/connect_people", messagesButton: "/i/chat", callsButton: "/i/calls",
    grokButton: "/i/grok", xPremiumButton: "/i/premium", moneyButton: "/i/money",
    historyButton: "/i/history", creatorStudioButton: "/i/jf/creators/studio", articles: "/compose/articles",
    profileButton: "/lists_premium", bookmarksButton: "/i/bookmarks", listsButton: "/someone/lists",
    topicsButton: "/someone/topics", communitiesButton: "/someone/communities", jobsButton: "/jobs",
    verifiedOrgsButton: "/i/verified-orgs",
  };
  const links = Object.entries(routes).map(([key, path]) =>
    `<a data-setting="${key}" href="${path}" aria-label="${key === "profileButton" ? "Profile" : "other"}"></a>`
  ).join("");
  document.body.innerHTML = rail(links + '<button data-setting="moreButton" data-slot="xds-menu-trigger">Más</button>') +
    `<main><nav>${links}</nav><article><a href="/i/chat">Chat</a></article></main>`;
  const items = [...document.querySelectorAll("[data-app-frame-nav] nav > *")];
  for (const item of items) {
    const key = item.dataset.setting;
    api.staticFeatures.sidebar({ [key]: "off" });
    assert.deepEqual(items.filter(hidden).map(node => node.dataset.setting), [key]);
    assert.equal(hidden(get(`main nav [data-setting="${key}"]`) || get("main article a")), false);
    api.staticFeatures.sidebar({ [key]: "on" });
    assert.equal(hidden(item), false);
  }
  assert.equal(document.querySelector(".mt-sidebar-button"), null);
});

test("Communities navigation also covers Your Communities without touching Home tabs or posts", () => {
  document.body.innerHTML = rail(`
    <button aria-label="Your Communities"></button>
    <button><span data-label="Your Communities"></span></button>
    <a href="/i/communities?source=rail"></a>
    <a data-testid="AppTabBar_Communities_Link"></a>`) +
    '<main><button role="tab" aria-label="Your Communities"></button><article><a href="/i/communities"></a></article></main>';
  const items = [...document.querySelectorAll("nav > *")];
  api.staticFeatures.sidebar({ communitiesButton: "off" });
  assert.ok(items.every(hidden));
  assert.ok(!hidden(get("main button")) && !hidden(get("article a")));
  api.staticFeatures.sidebar({ communitiesButton: "on" });
  assert.ok(!items.some(hidden));
});

test("new links are hidden by default and stored choices still apply", async () => {
  const { allSettingsKeys, defaultPreferences } = await import("../storage-keys.js");
  for (const key of ["callsButton", "moneyButton", "historyButton"]) {
    assert.ok(allSettingsKeys.includes(key));
    assert.equal(defaultPreferences[key], "off");
  }
  document.body.innerHTML = rail('<a href="/i/calls"></a><a href="/i/money"></a><a href="/i/history"></a>');
  api.staticFeatures.sidebar({ ...defaultPreferences, callsButton: "on" });
  assert.deepEqual([...document.querySelectorAll("nav a")].map(hidden), [false, true, true]);
});

test("translated Profile links remain hidden as the selected icon changes", () => {
  api.staticFeatures.sidebar({ profileButton: "off" });
  for (const icon of ["icon-person", "icon-person-fill"]) {
    document.body.innerHTML = rail(`<a aria-label="Perfil" href="/alicia"><svg data-icon="${icon}"></svg></a>`);
    assert.ok(hidden(get("nav a")));
  }
});

test("modern shortcuts follow Profile without inheriting its identity or duplicating native items", () => {
  document.body.innerHTML = rail(`
    <a href="/alice?source=nav" aria-label="Perfil" aria-current="page">
      <span><span aria-hidden="true"><svg data-icon="icon-person-fill"></svg></span>
      <span aria-hidden="true"><span data-label="Perfil">Perfil</span></span></span>
    </a>`);
  const profile = get('nav a');
  const apply = () => api.staticFeatures.sidebar({ profileButton: "off", listsButton: "on", topicsButton: "on", xPremiumButton: "on", communitiesButton: "on" });
  apply();
  const lists = get('[data-mt-shortcut="lists"]');
  assert.ok(hidden(profile));
  assert.equal(lists.pathname, "/alice/lists");
  assert.equal(lists.querySelector("[data-label]").dataset.label, "Lists");
  assert.equal(lists.hasAttribute("aria-current"), false);
  assert.equal(get('[data-mt-shortcut="xPremium"]').pathname, "/i/premium");
  assert.equal(get('[data-mt-shortcut="topics"]').pathname, "/alice/topics");
  assert.equal(get('[data-mt-shortcut="communities"]'), null);
  assert.equal([...document.querySelectorAll(".mt-sidebar-button")].filter(hidden).length, 0);
  apply();
  assert.equal(get('[data-mt-shortcut="lists"]'), lists);
  profile.href = "/bob/";
  apply();
  assert.equal(get('[data-mt-shortcut="lists"]').pathname, "/bob/lists");
  get("nav").insertAdjacentHTML("beforeend", `
    <a href="/bob/lists?from=menu"></a>
    <a href="/i/topics/"></a>
    <a href="/i/premium?source=bar"></a>`);
  apply();
  assert.equal(get(".mt-sidebar-button"), null);
  api.staticFeatures.sidebar({ listsButton: "off", topicsButton: "off", xPremiumButton: "off" });
  assert.equal([...document.querySelectorAll("nav a")].filter(hidden).length, 4);
});

test("logo, labels, centering and unread badges preserve the Home, account and compose controls", () => {
  document.body.innerHTML = rail(`
    <a href="/home"></a>
    <a href="/i/chat" aria-label="Chat (1 unread conversation)">
      <span>
        <span aria-hidden="true"><svg></svg><span class="absolute"><span aria-label="1">1</span></span></span>
        <span aria-hidden="true"><span data-label="Chat">Chat</span></span>
      </span>
    </a>`);
  const { currentRail, currentAccount, currentUnreadBadge, currentNavLabel } = api.selectors;
  const side = get(currentRail);
  assert.equal(get(currentNavLabel).textContent, "Chat");
  const badge = get(currentUnreadBadge);
  api.staticFeatures.navigation({ sidebarLogo: "off", unreadCountBadge: "off", navigationButtonsLabels: "never", navigationCenter: "on" });
  assert.ok(hidden(get('[aria-label="X"]')));
  assert.ok(hidden(badge));
  assert.equal(window.getComputedStyle(side).getPropertyValue("--x-sidebar-expanded"), "0");
  assert.match(window.getComputedStyle(get("[data-rail-overflow]")).justifyContent, /center/);
  for (const control of [currentAccount, "nav a", "nav svg", 'a[href="/compose/post"]']) assert.equal(hidden(get(control)), false);
  api.staticFeatures.navigation({ navigationButtonsLabels: "hover" });
  assert.match(get("#mt-style-navigationLabels").textContent, /:focus-within/);
  api.staticFeatures.navigation({ sidebarLogo: "on", unreadCountBadge: "on", navigationButtonsLabels: "always", navigationCenter: "off" });
  assert.equal(hidden(get('[aria-label="X"]')), false);
  assert.equal(hidden(badge), false);
  assert.equal(get("#mt-style-navigationLabels"), null);
  assert.equal(get("#mt-style-navigationCenter"), null);
});

const classic = `<header role="banner"><h1 role="heading"></h1><nav role="navigation">
  <a data-testid="AppTabBar_Home_Link"></a>
  <a data-testid="AppTabBar_DirectMessage_Link"></a>
  <a role="link" id="profile" href="/alice?from=nav" data-testid="AppTabBar_Profile_Link" aria-current="page">
    <div><div><svg><path d="M0 0"></path></svg></div><div dir="ltr"><span id="profile-label">Profile</span></div></div>
  </a>
</nav></header>`;

test("classic IDs and labels still toggle and hover styles do not linger", () => {
  document.body.innerHTML = classic;
  api.staticFeatures.sidebar({ messagesButton: "off" });
  assert.ok(hidden(get('[data-testid="AppTabBar_DirectMessage_Link"]')));
  assert.equal(hidden(get('[data-testid="AppTabBar_Home_Link"]')), false);
  const label = get("#profile-label").parentElement;
  api.staticFeatures.navigation({ navigationButtonsLabels: "hover" });
  assert.equal(window.getComputedStyle(label).opacity, "0");
  api.staticFeatures.navigation({ navigationButtonsLabels: "never" });
  assert.ok(hidden(label));
  api.staticFeatures.navigation({ navigationButtonsLabels: "always" });
  assert.equal(hidden(label), false);
  assert.notEqual(window.getComputedStyle(label).opacity, "0");
});

test("classic shortcuts follow account changes and yield to native links, even if X adds duplicates", () => {
  document.body.innerHTML = classic;
  const apply = () => api.staticFeatures.sidebar({ listsButton: "on", xPremiumButton: "on" });
  apply();
  const own = get('[data-mt-shortcut="lists"]');
  assert.equal(own.pathname, "/alice/lists");
  assert.equal(own.search, "");
  assert.equal(own.textContent.trim(), "Lists");
  assert.notEqual(own.querySelector("path").getAttribute("d"), "M0 0");
  assert.equal(own.hasAttribute("aria-current"), false);
  assert.equal(document.querySelectorAll("#profile-label").length, 1);
  apply();
  assert.equal(get('[data-mt-shortcut="lists"]'), own);
  get("#profile").href = "/bob/";
  apply();
  assert.equal(get('[data-mt-shortcut="lists"]').pathname, "/bob/lists");
  get("nav").insertAdjacentHTML("beforeend", `
    <a class="native" href="/bob/lists" aria-label="Listas"></a>
    <a class="native" href="/i/lists"></a>
    <a class="native" href="/i/premium_sign_up?source=nav"></a>`);
  const native = [...document.querySelectorAll(".native")];
  apply();
  assert.equal(get(".mt-sidebar-button"), null);
  assert.ok(native.every(node => node.isConnected));
  api.staticFeatures.sidebar({ listsButton: "off", xPremiumButton: "off" });
  assert.ok(native.every(hidden));
});

test("missing profile icons and incomplete account switches do not create broken links", () => {
  document.body.innerHTML = classic;
  const apply = () => api.staticFeatures.sidebar({ listsButton: "on" });
  apply();
  assert.ok(get(".mt-sidebar-button"));
  get("#profile svg").remove();
  apply();
  assert.equal(get(".mt-sidebar-button"), null);
  get("#profile").remove();
  apply();
  assert.equal(get(".mt-sidebar-button"), null);
});

test("legacy drawer controls exempt an explicitly opened Grok drawer and never hide a Chat page", () => {
  document.body.innerHTML = `<div data-testid="GrokDrawer"></div><div data-testid="DMDrawer"></div>
    <div data-testid="chat-drawer-root"></div><main><div data-testid="chat-drawer-main"></div></main>`;
  api.staticFeatures.navigation({ hideGrokDrawer: "on", hideMessagesDrawer: "on" });
  const grok = get('[data-testid="GrokDrawer"]');
  assert.ok(hidden(grok));
  assert.ok(hidden(get('[data-testid="DMDrawer"]')));
  assert.ok(hidden(get('[data-testid="chat-drawer-root"]')));
  assert.equal(hidden(get("main div")), false);
  grok.classList.add("mt-grok-drawer-enabled");
  assert.equal(hidden(grok), false);
  api.staticFeatures.navigation({ hideGrokDrawer: "off", hideMessagesDrawer: "off" });
  assert.equal(hidden(get('[data-testid="DMDrawer"]')), false);
});
