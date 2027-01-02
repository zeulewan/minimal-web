import assert from "node:assert/strict";
import test from "node:test";
import { compile, extract, modified, source, suffixGuard } from "../scripts/refresh-filters.mjs";

const now = Date.UTC(2027, 0, 3);
function header(title, timestamp = "02 Jan 2027 03:39") {
  return `[Adblock Plus 2.0]\n! Title: ${title}\n! Last modified: ${timestamp} UTC\n`;
}
const suffixes = [
  "com", "net", "org", "ms", "io", "co.uk", "公司.cn", "*.ck", "!www.ck",
  "// ===BEGIN PRIVATE DOMAINS===", "github.io", "cloudfront.net", "service.provider.net",
  "// ===END PRIVATE DOMAINS===",
].join("\n");
const unsafe = suffixGuard(suffixes);

test("only whole-domain blocks are imported as third-party rules", () => {
  const ads = [
    "||xn--bcher-kva.net^", "||Zed.com^", "||zed.com^", "||ad.net^$third-party", "||ok.cloudfront.net^",
    "||local.net^$~third-party", "||image.net^$image", "||specific.net^$domain=news.org",
    "||redirect.net^$redirect=noop", "||popup.net^$popup", "||script.net^$script,third-party",
    "||host.net^$third-party,domain=foo.com", "||host.net/some/path", "||host.net/path^",
    "||*.site.net^", "||127.0.0.1^", "||site.net:80^", "||.test.com^", "||bad-.net^",
    "||bad\u0000.net^", "||news.net^ ", "||name.net^$", "||example.net^$third-party$",
    "||" + "a".repeat(64) + ".com^", "||xn--abc.net^", "||foo.private^", "||a.onion^",
    "! ||comment.com^", "news.org##.ad", "@@||exception.org^", "<script>noop()</script>",
  ];
  const data = extract(ads.join("\r\n"), "||tracker.com^$third-party\n||GoOgLe-analytics.com^", unsafe);
  assert.deepEqual(data.ads, ["ad.net", "ok.cloudfront.net", "xn--bcher-kva.net", "zed.com"]);
  assert.deepEqual(data.trackers, ["google-analytics.com", "tracker.com"]);
});

test("global exceptions protect ancestors and descendants across both feeds", () => {
  const ads = [
    "||a.net^", "||cdn.a.net^", "||b.net^", "||cdn.b.net^", "||safe.b.net^",
    "||banned.net^", "||c.net^", "||d.net^", "||e.net^", "||f.net^", "||g.net^",
    "||ok.net^", "||unsafe.net^", "||unsafe.net^$badfilter", "||again.net^",
  ];
  const exceptions = [
    "@@||a.net^$third-party", "@@||safe.b.net^", "@@||banned.net^$script",
    "@@||c.net^$domain=example.com", "@@||d.net^$~third-party", "@@||e.net^$popup",
    "@@||f.net^$generichide", "@@||g.net^$badfilter", "@@||ok.net/special",
    "@@||again.net^", "||again.net^",
  ];
  const data = extract(ads.join("\n"), exceptions.join("\n"), unsafe);
  assert.deepEqual(data.ads, ["c.net", "cdn.b.net", "d.net", "e.net", "f.net", "g.net", "ok.net"]);
  assert.ok(!data.trackers.includes("again.net"));
});

test("ICANN, private and wildcard suffixes, their parents, and sensitive services are protected", () => {
  for (const host of ["co.uk", "github.io", "cloudfront.net", "provider.net", "service.provider.net",
    "foo.ck", "xn--55qx5d.cn", "host.invalid"]) assert.ok(unsafe(host), host);
  for (const host of ["tenant.github.io", "bar.co.uk", "www.ck", "bar.foo.ck", "a.com"]) {
    assert.ok(!unsafe(host), host);
  }
  const hosts = ["cloudfront.net", "a.hcaptcha.com", "challenges.cloudflare.com", "stripe.com",
    "cdn.paypal.com", "datadome.co", "accounts.google.com", "fonts.gstatic.com", "www.youtube.com",
    "cdn.cloudflare.net", "login.microsoftonline.com", "ads.cloudflare.net"];
  assert.deepEqual(extract(hosts.map(h => `||${h}^`).join("\n"), "", unsafe).ads, ["ads.cloudflare.net"]);
});

test("source identity and timestamp are checked before conversion", () => {
  const value = header("EasyList").replaceAll("\n", "\r\n");
  assert.equal(modified(value, "EasyList", now), Date.UTC(2027, 0, 2, 3, 39));
  for (const raw of [header("EasyPrivacy"), "<html>" + value, value.replace("UTC", "PST"),
    value.replace("Jan", "Jun"), header("EasyList", "01 Dec 2026 18:00"),
    header("EasyList", "03 Jan 2027 01:01"), header("EasyList", "02 Jan 2027 24:00")]) {
    assert.throws(() => modified(raw, "EasyList", now), /Invalid or stale/);
  }
  assert.throws(() => compile(value, header("EasyPrivacy"), suffixes, null, now), /allowlists/);
});

test("source downloads are limited to known HTTPS hosts and bounded decoded data", async t => {
  const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://easylist.to/easylist/easylist.txt");
    assert.equal(options.redirect, "error");
    assert.equal(options.credentials, "omit");
    assert.ok(options.signal instanceof AbortSignal);
    return new Response("sample");
  });
  await assert.rejects(source("other.txt"), /Unknown/);
  assert.equal(await source("easylist.txt"), "sample");
  mock.mock.mockImplementation(async () => new Response(null, { status: 302 }));
  await assert.rejects(source("easylist.txt"), /302/);
  mock.mock.mockImplementation(async () => new Response(new Uint8Array([255])));
  await assert.rejects(source("easylist.txt"), TypeError);
  mock.mock.mockImplementation(async () => new Response(new Uint8Array(8_000_001)));
  await assert.rejects(source("easylist.txt"), /size/);
});

test("CI produces deterministic data at the older timestamp and rejects churn or partial downloads", () => {
  const hosts = (prefix, count) => Array.from({ length: count }, (_, i) => `||${prefix}${i}.com^`).join("\n");
  const ads = header("EasyList") + [
    "||ad.doubleclick.net^", "||g.doubleclick.net^", "||pagead2.googlesyndication.com^",
    "||amazon-adsystem.com^", "||adnxs.com^", hosts("ad", 40_000),
    "! *** easylist:easylist/easylist_allowlist.txt ***",
  ].join("\n");
  const trackers = header("EasyPrivacy", "02 Jan 2027 02:11") + [
    "||googletagmanager.com^", "||bat.bing.com^", "||hotjar.com^", "||clarity.ms^", hosts("track", 35_000),
    "! *** easylist:easyprivacy/easyprivacy_allowlist.txt ***",
  ].join("\n");
  const psl = suffixes;
  assert.throws(() => compile(ads, trackers, psl.slice(0, -5), null, now), /Public Suffix/);
  const raw = compile(ads, trackers, psl, null, now);
  const lists = JSON.parse(raw);
  assert.equal(lists.version, Date.UTC(2027, 0, 2, 2, 11));
  assert.deepEqual(Object.keys(lists), ["schema", "version", "ads", "trackers"]);
  assert.equal(compile(ads, trackers, psl, lists, now), raw);
  const old = { ...lists, version: lists.version - 60_000 };
  assert.throws(() => compile(ads + "\n||new.com^", trackers, psl, lists, now), /change/);
  assert.throws(() => compile(ads + "\n" + hosts("new", 5_000), trackers, psl, old, now), /churn/);
  assert.throws(() => compile(ads, trackers.replace("||hotjar.com^", ""), psl, old, now), /coverage/);
  assert.throws(() => compile(ads.slice(0, 300), trackers, psl, old, now), /allowlists/);
});

test("reviewed domain additions go through the upstream exception and suffix checks", () => {
  const data = extract("@@||safe.net^", "", unsafe, {
    ads: ["safe.net", "github.io", "cdn.stripe.com", "ad.example.net"],
    trackers: ["pixel.safe.net", "stats.example.net"],
  });
  assert.deepEqual(data.ads, ["ad.example.net"]);
  assert.deepEqual(data.trackers, ["google-analytics.com", "stats.example.net"]);
  assert.throws(() => compile("", "", "", null, now, {
    revision: "2027-01-02T04:13:00Z", ads: ["*.example.net"], trackers: [],
  }), /supplemental/);
});
