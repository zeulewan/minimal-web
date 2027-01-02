import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { compile, extract, modified, source, suffixGuard } from "../scripts/refresh-filters.mjs";

const now = Date.UTC(2027, 0, 3);
function header(title, timestamp = "02 Jan 2027 03:39") {
  return `[Adblock Plus 2.0]\n! Title: ${title}\n! Last modified: ${timestamp} UTC\n`;
}
const suffixes = [
  "// VERSION: 2026-12-23_14-22-00_UTC",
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

function fixtures() {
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
  return { ads, trackers };
}

test("CI validates source revisions and rejects partial feeds or excessive churn", () => {
  const { ads, trackers } = fixtures();
  const initial = compile(ads, trackers, suffixes, null, now);
  assert.equal(initial.data.version, Date.UTC(2027, 0, 2, 3, 39));
  assert.deepEqual(Object.keys(initial.data), ["schema", "version", "ads", "trackers"]);
  assert.equal(compile(ads, trackers, suffixes, initial, now), initial);
  assert.throws(() => compile(ads, trackers, suffixes.slice(0, -5), initial, now), /Public Suffix/);
  assert.throws(() => compile(ads, trackers, suffixes.replace("VERSION", "missing"), initial, now), /revision/);
  const updated = ads.replace("03:39", "03:49");
  const additions = Array.from({ length: 5_000 }, (_, i) => `||new${i}.com^`).join("\n");
  assert.throws(() => compile(updated + "\n" + additions, trackers, suffixes, initial, now), /churn/);
  assert.throws(() => compile(ads, trackers.replace("||hotjar.com^", ""), suffixes, null, now), /coverage/);
  assert.throws(() => compile(ads.slice(0, 300), trackers, suffixes, initial, now), /allowlists/);
});

test("lagging sources and a simultaneous supplemental revision each advance changed lists", () => {
  const { ads, trackers } = fixtures();
  const extra = { revision: "2027-01-02T04:13:00Z", ads: ["more.com"], trackers: [] };
  const initial = compile(ads, trackers, suffixes, null, now, extra);
  assert.equal(initial.data.version, Date.parse(extra.revision));
  const changed = ads.replace("03:39", "04:13") + "\n||another.com^";
  const next = compile(changed, trackers, suffixes, initial, now, extra);
  assert.equal(next.data.version, initial.data.version + 1);
  assert.ok(next.data.ads.includes("another.com"));
  const lagging = trackers.replace("02:11", "04:07") + "\n||tracker.com^";
  const latest = compile(changed, lagging, suffixes, next, now, extra);
  assert.equal(latest.data.version, next.data.version + 1);
  assert.ok(latest.data.trackers.includes("tracker.com"));
  assert.deepEqual(compile(changed, lagging, suffixes, next, now + 60_000, extra), latest);
  const later = { ...extra, revision: "2027-01-02T04:14:00Z" };
  assert.equal(compile(changed, lagging, suffixes, latest, now, later), latest);
  const more = compile(changed, lagging, suffixes, latest, now, { ...later, ads: ["two.com"] });
  assert.equal(more.data.version, Date.parse(later.revision));
  assert.equal(compile(changed.replace("04:13", "04:19"), lagging, suffixes, latest, now, extra), latest);
  assert.equal(compile(changed, lagging, suffixes, latest, now, extra), latest);
});

test("rejects per-source regressions, same-revision rewrites and mismatched snapshots", () => {
  const { ads, trackers } = fixtures();
  const extra = { revision: "2027-01-02T04:13:00Z", ads: ["more.com"], trackers: [] };
  const original = compile(ads, trackers, suffixes, null, now, extra);
  const newer = ads.replace("03:39", "04:45");
  assert.throws(() => compile(ads.replace("03:39", "03:38"), trackers, suffixes, original, now, extra), /Older easylist/);
  assert.throws(() => compile(newer, trackers.replace("02:11", "02:10"), suffixes, original, now, extra), /Older easyprivacy/);
  assert.throws(() => compile(newer, trackers, suffixes.replace("12-23", "12-21"), original, now, extra), /Older publicSuffix/);
  assert.throws(() => compile(newer, trackers, suffixes, original, now, { ...extra, revision: "2027-01-01T00:00:00Z" }), /Older supplemental/);
  assert.throws(() => compile(ads + "\n||new.com^", trackers, suffixes, original, now, extra), /change without/);
  assert.throws(() => compile(newer, trackers, suffixes, original, now, { ...extra, ads: [] }), /change without/);
  const altered = { ...original.data, ads: original.data.ads.slice(1) };
  assert.throws(() => compile(ads, trackers, suffixes, { ...original, data: altered }, now, extra), /sources.json/);
  const sha256 = createHash("sha256").update(JSON.stringify(altered, null, 1) + "\n").digest("hex");
  const tampered = { data: altered, metadata: { ...original.metadata, sha256 } };
  assert.throws(() => compile(ads, trackers, suffixes, tampered, now, extra), /identical inputs/);
});

test("checked-in filter snapshot matches the published input metadata", () => {
  const raw = readFileSync(new URL("../docs/filters/v1.json", import.meta.url));
  const metadata = JSON.parse(readFileSync(new URL("../docs/filters/sources.json", import.meta.url)));
  assert.equal(createHash("sha256").update(raw).digest("hex"), metadata.sha256);
  assert.equal(JSON.parse(raw).version, metadata.version);
  assert.deepEqual(Object.keys(metadata.inputs), ["easylist", "easyprivacy", "publicSuffix", "supplemental"]);
  for (const { modified, sha256 } of Object.values(metadata.inputs)) {
    assert.ok(Date.parse(modified) <= metadata.version);
    assert.match(sha256, /^[a-f0-9]{64}$/);
  }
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
