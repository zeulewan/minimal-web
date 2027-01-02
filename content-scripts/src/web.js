// SPDX-License-Identifier: MIT
import { siteForHost } from "../../sites.js";
import { mobileProtection } from "../../storage-keys.js";
import applyCookieNotices from "./sites/cookieNotices.js";

// Recognizable ad slots, including late inserts. Avoid generic banners,
// articles, ads dashboards, and other containers holding real content.
const adSlots = `
  ins.adsbygoogle, [id^="div-gpt-ad-"], [id^="google_ads_iframe_"],
  iframe[src^="https://googleads.g.doubleclick.net/"],
  .textads.adsbox, .ad-unit.ad-space, .banner_ads.adsbox, .afs_ads.ad-zone,
  :is(img, embed)[src*="/banners/"]:is([src*="_ads_banner." i], [src*="/ads_banner." i]),
  object[data*="/banners/"]:is([data*="_ads_banner." i], [data*="/ads_banner." i]) {
    display: none !important;
  }
`;

const host = location.hostname;
const keys = ["extensionStatus", "filterState", "builtInProtection", "blockAds"];
const excluded = domains => domains?.some(domain => host === domain || host.endsWith("." + domain));
let style, stopCookies, revision = 0;

function refresh() {
  const request = ++revision;
  chrome.storage.local.get(keys, prefs => {
    if (chrome.runtime.lastError || request !== revision) return;
    const { pausedSites, cookiePausedSites } = prefs.filterState ?? {};
    const active = prefs.extensionStatus !== "off";
    const builtIn = prefs.builtInProtection ? prefs.builtInProtection === "on" : mobileProtection(navigator);
    if (active && builtIn && prefs.blockAds !== "off" && !excluded(pausedSites)) {
      if (!style?.isConnected) {
        style = document.createElement("style");
        style.id = "mt-style-web-ads";
        style.textContent = adSlots;
        (document.head || document.documentElement).append(style);
      }
    } else {
      style?.remove();
      style = undefined;
    }
    if (active && !excluded(cookiePausedSites ?? pausedSites)) {
      stopCookies ??= applyCookieNotices();
    } else {
      stopCookies?.();
      stopCookies = undefined;
    }
  });
}

// The feed integration already answers this message on its HTTPS origins.
if (location.protocol !== "https:" || !siteForHost(host)) {
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message === "minimal-web:site") reply({ site: "web", host });
  });
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && keys.some(key => key in changes)) refresh();
});
window.addEventListener("pageshow", event => { if (event.persisted) refresh(); });
refresh();
