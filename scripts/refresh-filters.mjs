// Build the public, data-only filter snapshot. No dependencies or browser state.
// Run with no arguments, or provide a directory with easylist.txt and
// easyprivacy.txt. Include public_suffix_list.dat for a fully offline rebuild.
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { domainToASCII, domainToUnicode, pathToFileURL } from "node:url";
import { checkChange, isHost, MAX_BYTES, validateLists } from "../background/filter-rules.js";

const sources = {
  "easylist.txt": "https://easylist.to/easylist/easylist.txt",
  "easyprivacy.txt": "https://easylist.to/easylist/easyprivacy.txt",
  "public_suffix_list.dat": "https://publicsuffix.org/list/public_suffix_list.dat",
};
const MAX_SOURCE_BYTES = 8_000_000;
const DAY = 86_400_000;

async function optionalRead(path) {
  try {
    return await readFile(path);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

export async function source(name, directory) {
  if (!Object.hasOwn(sources, name)) throw Error("Unknown filter source");
  let bytes;
  if (directory) {
    const path = join(directory, name);
    bytes = name === "public_suffix_list.dat" ? await optionalRead(path) : await readFile(path);
  }
  if (!bytes) {
    const response = await fetch(sources[name], {
      redirect: "error", credentials: "omit", signal: AbortSignal.timeout(45_000),
    });
    if (response.status !== 200) throw Error(`${name}: HTTP ${response.status}`);
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > MAX_SOURCE_BYTES) throw Error(`${name} exceeds size limit`);
      chunks.push(chunk);
    }
    bytes = Buffer.concat(chunks);
  }
  if (bytes.length > MAX_SOURCE_BYTES) throw Error(`${name} exceeds size limit`);
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export function modified(text, title, now) {
  const header = text.slice(0, 1024);
  const raw = header.match(/^! Last modified: (\d\d [A-Z][a-z]{2} \d{4} \d\d:\d\d) UTC$/m)?.[1];
  const stamp = Date.parse(raw + ":00 GMT");
  // Reject normalized invalid dates (such as 31 Feb) as well as stale feeds.
  if (!/^\[Adblock Plus \d+\.\d+\]\r?\n/.test(header) ||
      header.match(/^! Title: (.+)$/m)?.[1] !== title || !Number.isSafeInteger(stamp) ||
      new Date(stamp).toUTCString().slice(5, 22) !== raw ||
      stamp > now + 3_600_000 || stamp < now - 7 * DAY) {
    throw Error(`Invalid or stale ${title} header`);
  }
  return stamp;
}

// DNR matches a domain AND all its descendants. Also exclude ancestors of
// suffixes, e.g. the shared hosting provider above several regional suffixes.
function addParents(set, host) {
  for (; host.includes("."); host = host.slice(host.indexOf(".") + 1)) set.add(host);
}

export function suffixGuard(text) {
  const top = new Set();
  const shared = new Set();
  const wildcards = new Set();
  const exceptions = new Set();
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith("//")) continue;
    const host = domainToASCII(line.replace(/^(?:!|\*\.)/, ""));
    if (!host) throw Error("Malformed public suffix");
    if (line.startsWith("!")) {
      exceptions.add(host);
      continue;
    }
    top.add(host.slice(host.lastIndexOf(".") + 1));
    if (line.startsWith("*.")) wildcards.add(host);
    addParents(shared, host);
  }
  return host => !top.has(host.slice(host.lastIndexOf(".") + 1)) || shared.has(host) ||
    (wildcards.has(host.slice(host.indexOf(".") + 1)) && !exceptions.has(host));
}

// Avoid breaking payment, anti-fraud and CAPTCHA flows. Keep specific ad
// tenants on shared CDNs eligible, but never include the entire CDN.
const sensitive = new Set([
  "hcaptcha.com", "recaptcha.net", "challenges.cloudflare.com", "datadome.co",
  "ddos-guard.net", "perimeterx.net", "online-metrix.net", "iesnare.com",
  "iovation.com", "fpt.microsoft.com", "stripe.com", "stripe.network",
  "paypal.com", "paypalobjects.com", "adyen.com", "braintreegateway.com",
  "accounts.google.com", "login.microsoftonline.com", "appleid.apple.com",
]);
const sharedNetworks = [
  "akamaihd.net", "akamaized.net", "fastly.net", "azureedge.net", "cloudinary.com",
  "cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com", "unpkg.com",
  "cdn.shopify.com", "cdn.cloudflare.net", "cdnjs.cloudflare.com", "wp.com",
  "www.youtube.com", "m.youtube.com", "www.facebook.com", "m.facebook.com",
  "www.x.com", "www.google.com", "mobile.x.com", "connect.facebook.net",
];

export function extract(easylist, easyprivacy, unsafeSuffix, extra) {
  const protectedParents = new Set(sharedNetworks);
  const exceptions = new Set(sensitive);
  // Minimal Web includes this dedicated tracker for all third-party resources.
  // Its upstream script/XHR rule alone would not be a whole-domain rule.
  // Apply the same suffix and exception policy to manually reviewed hosts.
  const candidates = [new Set(extra?.ads), new Set(["google-analytics.com", ...(extra?.trackers ?? [])])];
  for (const [index, text] of [easylist, easyprivacy].entries()) {
    for (const line of text.split(/\r?\n/)) {
      const rule = /^(\|\||@@\|\|)([a-zA-Z0-9.-]{1,253})\^(?:\$(.+))?$/.exec(line);
      if (!rule) continue;
      const host = rule[2].toLowerCase();
      if (!isHost(host)) continue;
      if (host.includes("xn--")) {
        const unicode = domainToUnicode(host);
        if (!unicode || /(?:^|\.)xn--/.test(unicode) || domainToASCII(unicode) !== host) continue;
      }
      const flags = rule[3]?.split(",") ?? [];
      if (rule[1] === "@@||") {
        // Site- and path-scoped exceptions cannot be expressed in this file.
        // Honor global host exceptions, including those for resource types.
        if (!flags.some(flag => flag.startsWith("domain=") || flag === "~third-party" ||
            ["badfilter", "generichide", "elemhide", "popup"].includes(flag))) exceptions.add(host);
      } else if (flags.includes("badfilter")) {
        exceptions.add(host);
      } else if (!flags.length || rule[3] === "third-party") {
        candidates[index].add(host);
      }
    }
  }
  for (const host of exceptions) addParents(protectedParents, host);
  function allowed(host) {
    if (unsafeSuffix(host) || protectedParents.has(host)) return false;
    for (let h = host; h.includes("."); h = h.slice(h.indexOf(".") + 1)) {
      if (exceptions.has(h)) return false;
    }
    return true;
  }
  const [ads, trackers] = candidates.map(set => [...set].filter(allowed).sort());
  return { ads, trackers };
}

const digest = text => createHash("sha256").update(text).digest("hex");
const serialize = data => JSON.stringify(data, null, 1) + "\n";

function revision(text, timestamp) {
  return { modified: new Date(timestamp).toISOString(), sha256: digest(text.replaceAll("\r\n", "\n")) };
}

// Compare each source with the inputs that produced the last published lists.
// A single maximum timestamp cannot distinguish a lagging feed from a rollback.
function checkSources(previous, inputs) {
  const { data, metadata } = previous;
  if (metadata?.version !== data.version || metadata.sha256 !== digest(serialize(data))) {
    throw Error("Filter snapshot does not match sources.json");
  }
  let advanced = false;
  for (const [name, next] of Object.entries(inputs)) {
    const old = metadata.inputs?.[name];
    const prior = Date.parse(old?.modified);
    if (!Number.isSafeInteger(prior) || prior > data.version || !/^[a-f0-9]{64}$/.test(old?.sha256)) {
      throw Error(`Invalid prior ${name} revision`);
    }
    const current = Date.parse(next.modified);
    if (current < prior) throw Error(`Older ${name} revision`);
    if (current === prior && next.sha256 !== old.sha256) {
      throw Error(`Unexpected ${name} change without a new revision`);
    }
    if (current > prior) advanced = true;
  }
  return advanced;
}

export function compile(easylist, easyprivacy, suffixes, previous, now = Date.now(), extra) {
  const reviewed = extra ? Date.parse(extra.revision) : 0;
  if (extra && (typeof extra.revision !== "string" || !extra.revision.endsWith("Z") ||
      !Number.isSafeInteger(reviewed) || reviewed > now ||
      ![extra.ads, extra.trackers].every(list => Array.isArray(list) && list.length <= 500 &&
        list.every((host, i) => isHost(host) && (!i || list[i - 1] < host))))) {
    throw Error("Invalid supplemental list");
  }
  const adsTime = modified(easylist, "EasyList", now);
  const privacyTime = modified(easyprivacy, "EasyPrivacy", now);
  // Both files end with exceptions. A truncated download can have every
  // required block and still lack critical allowlists.
  if (!easylist.includes("easylist/easylist_allowlist.txt") ||
      !easyprivacy.includes("easyprivacy/easyprivacy_allowlist.txt")) {
    throw Error("Incomplete allowlists");
  }
  const guard = suffixGuard(suffixes);
  if (!suffixes.includes("// ===END PRIVATE DOMAINS===") ||
      !guard("co.uk") || !guard("github.io") || !guard("cloudfront.net") || guard("example.com")) {
    throw Error("Incomplete Public Suffix List");
  }
  const suffixHeader = suffixes.match(/^\/\/ VERSION: (\d{4}-\d\d-\d\d)_(\d\d-\d\d-\d\d)_UTC$/m);
  const suffixISO = suffixHeader && `${suffixHeader[1]}T${suffixHeader[2].replaceAll("-", ":")}.000Z`;
  const suffixTime = Date.parse(suffixISO);
  if (!Number.isSafeInteger(suffixTime) || new Date(suffixTime).toISOString() !== suffixISO ||
      suffixTime > now + 3_600_000) {
    throw Error("Invalid Public Suffix List revision");
  }
  const inputs = {
    easylist: revision(easylist, adsTime),
    easyprivacy: revision(easyprivacy, privacyTime),
    publicSuffix: revision(suffixes, suffixTime),
    supplemental: revision(JSON.stringify(extra ?? null), reviewed),
  };
  const advanced = !previous || checkSources(previous, inputs);
  // A lagging source can advance without exceeding the newest timestamp.
  // One millisecond breaks ties without using wall-clock build time.
  const version = Math.max(adsTime, privacyTime, suffixTime, reviewed, (previous?.data.version ?? 0) + 1);
  const data = validateLists({ schema: 1, version, ...extract(easylist, easyprivacy, guard, extra) }, now);
  for (const [category, minimum, required] of [
    ["ads", 40_000, ["g.doubleclick.net", "ad.doubleclick.net", "pagead2.googlesyndication.com",
      "amazon-adsystem.com", "adnxs.com"]],
    ["trackers", 35_000, ["googletagmanager.com", "google-analytics.com", "hotjar.com", "bat.bing.com", "clarity.ms"]],
  ]) {
    if (data[category].length < minimum || !required.every(host => data[category].includes(host))) {
      throw Error(`Incomplete ${category} coverage`);
    }
  }
  if (previous) {
    const prior = validateLists(previous.data, now);
    // Avoid timestamp-only commits and unnecessary mobile rule recompilation.
    if (["ads", "trackers"].every(key => data[key].length === prior[key].length &&
        data[key].every((host, i) => host === prior[key][i]))) return previous;
    if (!advanced) throw Error("Filter output changed with identical inputs");
    checkChange(prior, data);
    // Daily imports should have much less churn than old client snapshots.
    for (const category of ["ads", "trackers"]) {
      const old = new Set(prior[category]);
      const added = data[category].filter(host => !old.has(host)).length;
      const removed = old.size + added - data[category].length;
      if (added + removed > old.size * 0.1) throw Error(`Excessive ${category} churn`);
    }
  }
  const json = serialize(data);
  if (Buffer.byteLength(json) > MAX_BYTES) throw Error("Filter output too large");
  return { data, metadata: { version, sha256: digest(json), inputs } };
}

async function writeSnapshot(target, data) {
  const temp = new URL(target.href + `.${process.pid}.tmp`);
  try {
    await writeFile(temp, serialize(data), { flag: "wx" });
    await rename(temp, target);
  } finally {
    await rm(temp, { force: true });
  }
}

async function refresh(directory) {
  const target = new URL("../docs/filters/v1.json", import.meta.url);
  const provenance = new URL("sources.json", target);
  const raw = await optionalRead(target);
  const manifest = await optionalRead(provenance);
  if (Boolean(raw) !== Boolean(manifest)) throw Error("Missing filter snapshot or sources.json");
  const previous = raw && { data: JSON.parse(raw), metadata: JSON.parse(manifest) };
  const inputs = await Promise.all(Object.keys(sources).map(name => source(name, directory)));
  const extra = JSON.parse(await readFile(new URL("supplemental-domains.json", import.meta.url)));
  const snapshot = compile(...inputs, previous, Date.now(), extra);
  const { version, ads, trackers } = snapshot.data;
  console.log(`${new Date(version).toISOString()} · ${ads.length} ad and ${trackers.length} tracker domains`);
  if (snapshot === previous) return;
  await mkdir(new URL(".", target), { recursive: true });
  await writeSnapshot(target, snapshot.data);
  await writeSnapshot(provenance, snapshot.metadata);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length > 3) throw Error("Usage: node scripts/refresh-filters.mjs [directory]");
  await refresh(process.argv[2]);
}
