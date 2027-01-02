import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkChange, isHost, makeRules, MAX_BYTES, validateLists } from "../background/filter-rules.js";

const raw = readFileSync(new URL("../docs/filters/v1.json", import.meta.url));
const lists = JSON.parse(raw);

test("packaged lists meet runtime limits and cover commonly embedded ad and tracker hosts", () => {
  assert.ok(raw.length < MAX_BYTES);
  validateLists(lists);
  for (const host of ["pagead2.googlesyndication.com", "g.doubleclick.net", "amazon-adsystem.com", "adnxs.com"]) {
    assert.ok(lists.ads.includes(host), host);
  }
  for (const host of ["google-analytics.com", "googletagmanager.com", "bat.bing.com", "hotjar.com", "clarity.ms"]) {
    assert.ok(lists.trackers.includes(host), host);
  }
  for (const host of ["google.com", "youtube.com", "ytimg.com", "facebook.com", "x.com", "stripe.com", "github.com"]) {
    assert.ok(!lists.ads.includes(host) && !lists.trackers.includes(host));
  }
});

test("domain validation rejects rule syntax, addresses and oversized labels", () => {
  for (const name of ["co", "foo.", "xn--.com", "COMPANY.COM", "127.0.0.1", "foo_*._", "casino.test^",
    "foo.bar/site", "foo.com:80", "ab-.net", "-ad.example", "a".repeat(64) + ".com", null, {}, "a..com"]) {
    assert.equal(isHost(name), false, String(name));
  }
  assert.ok(isHost("a.xn--bcher-kva.de"));
});

test("rejects partial, malformed, unsafe, future, rolled back and unexpectedly changed updates", () => {
  for (const changes of [{ schema: 2 }, { action: "allow" }, { version: Date.now() + 86400000 },
    { trackers: [] }, { ads: [...lists.ads, "bad"] }, { trackers: [...lists.trackers].reverse() },
    { ads: [...lists.ads, "google.com"].sort() }, { ads: [...lists.ads, lists.ads.at(-1)] }]) {
    assert.throws(() => validateLists({ ...lists, ...changes }));
  }
  checkChange(lists, lists);
  const added = { ...lists, ads: [...lists.ads, "zzz.ads.example"].sort() };
  assert.throws(() => checkChange(lists, added));
  assert.throws(() => checkChange(lists, { ...lists, version: lists.version - 1 }));
  assert.throws(() => checkChange(lists, { ...lists, version: lists.version + 1, ads: lists.ads.slice(20000) }));
  checkChange(lists, { ...added, version: lists.version + 1 });
});

test("rules cover both lists within the lowest dynamic quota, with separate switches and exception priority", () => {
  const all = makeRules(lists, {}, ["news.example"]);
  assert.ok(all.length < 5000);
  assert.deepEqual(all.map(r => r.id), all.map((_, i) => i + 1));
  const pause = all.pop();
  assert.equal(pause.action.type, "allowAllRequests");
  assert.deepEqual(pause.condition, { urlFilter: "||news.example^", resourceTypes: ["main_frame"] });
  for (const rule of all) {
    assert.ok(rule.priority < pause.priority);
    assert.equal(rule.action.type, "block");
    if (rule.condition.regexFilter) {
      assert.ok(rule.condition.regexFilter.startsWith("^https?://"));
      assert.ok(rule.condition.regexFilter.endsWith("$"));
      assert.ok(rule.condition.resourceTypes.length);
      continue;
    }
    assert.equal(rule.condition.domainType, "thirdParty");
    assert.ok(!rule.condition.resourceTypes?.includes("main_frame"));
    assert.ok(rule.condition.requestDomains?.length || rule.condition.urlFilter?.startsWith("||"));
  }
  const hosts = prefs => makeRules(lists, prefs, []).flatMap(rule => rule.condition.requestDomains ?? []);
  assert.deepEqual(hosts({ blockAds: "off" }), lists.trackers);
  assert.deepEqual(hosts({ blockTrackers: "off" }), lists.ads);
  assert.deepEqual(makeRules(lists, { extensionStatus: "off" }, ["news.example"]), []);
  assert.deepEqual(makeRules(lists, { blockTrackers: "off", blockAds: "off" }, ["news.example"]), []);
  assert.throws(() => makeRules(lists, {}, ["*"]));
});

test("mobile telemetry and third-party ad loaders honor categories without blocking shared hosts", () => {
  const ads = makeRules(lists, { blockTrackers: "off" }, []);
  const trackers = makeRules(lists, { blockAds: "off" }, []);
  const matches = (rules, path) => rules.some(r => r.condition.urlFilter === path && r.condition.domainType === "thirdParty");
  for (const path of ["||an.yandex.ru/system/context.js", "||yandex.ru/ads/system/context.js", "||yandex.com/ads/system/context.js"]) {
    assert.ok(matches(ads, path));
    assert.ok(!matches(trackers, path));
  }
  assert.ok(matches(trackers, "||udc.yahoo.com/v2/public/yql?"));
  assert.ok(!matches(ads, "||udc.yahoo.com/v2/public/yql?"));
  for (const host of ["tracking.rus.miui.com", "iot-logser.realme.com", "iot-eu-logser.realme.com", "log.byteoversea.com"]) {
    assert.ok(lists.trackers.includes(host), host);
  }
  for (const host of ["yandex.com", "yandex.ru", "yahoo.com", "realme.com", "miui.com", "byteoversea.com"]) {
    assert.ok(!lists.ads.includes(host) && !lists.trackers.includes(host), host);
  }
});

test("WebKit receives a trailing separator and other engines receive plain DNS names", () => {
  const data = { ads: ["360ads.com", "ad.example"], trackers: [] };
  assert.deepEqual(makeRules(data, {}, [], true)[0].condition.requestDomains, ["360ads.com^", "ad.example^"]);
  assert.deepEqual(makeRules(data, {}, [], false)[0].condition.requestDomains, ["360ads.com", "ad.example"]);
});

test("same-site blocking is limited to explicit ad assets and cannot match a URL inside a search or redirect", () => {
  const rules = prefs => makeRules(lists, prefs, []).map(r => r.condition).filter(c => c.regexFilter);
  assert.equal(rules({ blockAds: "off" }).length, 0);
  const ads = rules({ blockTrackers: "off" });
  const blocked = (file, type) => ads.some(c => c.resourceTypes.includes(type) && new RegExp(c.regexFilter, "i").test("https://news.example/" + file));
  for (const url of ["pagead.js", "assets/widget/ads.js?v=4", "ads/adsbygoogle.js", "cdn/ads/ads.js"]) {
    assert.ok(blocked(url, "script"), url);
    assert.ok(!blocked(url, "main_frame"));
    assert.ok(!blocked(url, "xmlhttprequest"));
  }
  for (const url of ["cdn/banners/footer_ads_banner.gif", "banners/ads-banner.png?v=3"]) {
    assert.ok(blocked(url, "image"));
    assert.ok(blocked(url, "xmlhttprequest"));
    assert.ok(!blocked(url, "main_frame"));
  }
  for (const url of ["app/ads.js", "widget/ads.json", "downloads/pagead.js.map", "?src=/widget/ads.js",
    "img?redirect=/banners/ads_banner.gif", "banners/downloads_banner.gif", "banners/news.png", "pagead.js/inner"]) {
    for (const type of ["image", "script", "xmlhttprequest"]) assert.ok(!blocked(url, type), url);
  }
});

test("diagnostics respect the tracker switch, vendor services and compatibility exceptions", () => {
  for (const [host, site] of [["js.sentry-cdn.com", "etsy.com"], ["browser.sentry-cdn.com", "ocado.com"],
    ["business-api.tiktok.com", "tiktok.com"], ["udc.yahoo.com", "aol.com"], ["grs.hicloud.com", "huawei.com"]]) {
    const lookup = prefs => makeRules(lists, prefs, []).find(r => r.condition.urlFilter === "||" + host + "^");
    assert.equal(lookup({ blockTrackers: "off" }), undefined);
    const { condition } = lookup({ blockAds: "off" });
    assert.equal(condition.domainType, "thirdParty");
    assert.ok(condition.excludedInitiatorDomains.includes(site));
    assert.ok(!condition.resourceTypes.includes("sub_frame"));
  }
});
