// SPDX-License-Identifier: MIT
// Only domain names are data. Actions, conditions, paths and priorities always
// come from the installed extension, never from downloaded lists.
const labels = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,58}[a-z0-9])$/;
export const isHost = host => typeof host === "string" && host.length <= 253 && labels.test(host);
const protectedHosts = new Set([
  "co.uk", "com.au", "co.jp", "co.nz", "co.in", "com.br", "com.cn", "com.mx",
  "github.com", "github.io", "githubusercontent.com", "raw.githubusercontent.com",
  "apple.com", "icloud.com", "google.com", "gstatic.com", "googleapis.com",
  "googleusercontent.com", "bing.com", "youtube.com", "ytimg.com", "googlevideo.com",
  "facebook.com", "facebook.net", "fbcdn.net", "x.com", "twimg.com", "microsoft.com",
  "live.com", "amazon.com", "amazonaws.com", "cloudfront.net", "cloudflare.com",
  "jsdelivr.net", "stripe.com", "paypal.com", "mozilla.org", "wikipedia.org",
]);
export const MAX_BYTES = 4_000_000;
export const categories = ["ads", "trackers"];

export function validateLists(data, now = Date.now()) {
  if (data?.schema !== 1 || Object.keys(data).sort().join() !== "ads,schema,trackers,version" ||
      !Number.isSafeInteger(data.version) || data.version < Date.UTC(2025, 0) ||
      data.version > now + 36e5) throw Error("Invalid filter version");
  for (const key of categories) {
    const list = data[key];
    if (!Array.isArray(list) || list.length < 10000 || list.length > 80000 ||
        !list.every((host, i) => isHost(host) && (!i || list[i - 1] < host) && !protectedHosts.has(host))) {
      throw Error("Invalid filter domains");
    }
  }
  if (data.ads.length + data.trackers.length > 130000) throw Error("Too many filters");
  return data;
}

export function checkChange(current, next) {
  if (next.version < current.version) throw Error("Older filter version");
  for (const key of categories) {
    const previous = new Set(current[key]);
    const common = next[key].reduce((count, host) => count + Number(previous.has(host)), 0);
    const limit = next.version === current.version ? 1 : 0.7;
    if (common < Math.max(previous.size, next[key].length) * limit) throw Error("Unexpected list change");
  }
}

// Specific ad and pixel endpoints on shared domains. Never block the entire
// host for these, since it may also serve sign-in or embedded content.
const paths = {
  ads: [
    "||ads.google.com^", "||adservice.google.com^", "||ads.youtube.com^",
    "||ads.reddit.com^", "||ads.tiktok.com^", "||ads.yahoo.com^", "||ads.pinterest.com^",
    "||google.com/pagead/", "||google.com/ads/measurement/", "||google.com/adsense/",
    "||googleadservices.com/pagead/", "||googlesyndication.com/pagead/",
    "||doubleclick.net/pagead/", "||doubleclick.net/gampad/", "||doubleclick.net/ads/",
    "||imasdk.googleapis.com/js/sdkloader/ima3", "||youtube.com/api/stats/ads",
    "||youtube.com/pagead/", "||amazon.com/adserver/",
    "||an.yandex.ru/system/context.js", "||yandex.ru/ads/system/context.js", "||yandex.com/ads/system/context.js",
  ],
  trackers: [
    "||facebook.com/tr/", "||facebook.com/tr?", "||connect.facebook.net/*/fbevents.js",
    "||connect.facebook.net/signals/", "||linkedin.com/px/", "||linkedin.com/insightTag",
    "||google.com/ccm/collect", "||google.com/g/collect", "||google.com/gen_204?",
    "||bing.com/fd/ls/", "||amazon.com/aan/", "||reddit.com/api/v1/ads/pixel/",
    "||cdn.amplitude.com/libs/", "||snap.licdn.com/li.lms-analytics/", "||t.co/i/adsct",
    "||udc.yahoo.com/v2/public/yql?",
  ],
};

export function makeRules(lists, preferences, pausedSites, webkit = false) {
  const rules = [];
  if (preferences.builtInProtection === "off" || preferences.extensionStatus === "off") return rules;
  const block = condition => rules.push({
    id: rules.length + 1, priority: 1, action: { type: "block" },
    // The default DNR resource types exclude main_frame. Never block a visit.
    condition: { domainType: "thirdParty", ...condition },
  });
  for (const key of categories) {
    if (preferences[key === "ads" ? "blockAds" : "blockTrackers"] === "off") continue;
    const hosts = lists[key];
    for (let i = 0; i < hosts.length; i += 500) {
      const group = hosts.slice(i, i + 500);
      // WebKit expands each entry into a "||host" URL pattern. Without
      // a separator it also blocks host.example and similar longer names.
      block({ requestDomains: webkit ? group.map(host => host + "^") : group });
    }
    for (const urlFilter of paths[key]) block({ urlFilter });
  }
  if (rules.length) for (const host of pausedSites) {
    if (!isHost(host)) throw Error("Invalid site");
    rules.push({
      id: rules.length + 1, priority: 10, action: { type: "allowAllRequests" },
      condition: { urlFilter: "||" + host + "^", resourceTypes: ["main_frame"] },
    });
  }
  return rules;
}
