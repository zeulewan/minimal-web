import { allSettingsKeys, KeyExtensionStatus, mobileProtection } from "../../../storage-keys";
import { runDynamicFeatures, stopDynamicFeatures } from "./features/dynamic";
import { startMobileX } from "./features/mobileX";
import { applyStaticFeatures } from "./features/static";
import { changeTitleNotifications } from "./options/interface";
import addStyleSheet from "./utilities/addStyleSheet";
import isMutationSkippable from "./utilities/isMutationSkippable";
import { getStorage } from "./utilities/storage";
import throttle from "./utilities/throttle";

// Keep settings changes on another site from refreshing X mid-composition.
const xKeys = allSettingsKeys.filter(key =>
  !key.startsWith("youtube") && !key.startsWith("facebook") &&
  !["builtInProtection", "blockAds", "blockTrackers", "autoUpdateFilters"].includes(key)
);

export const addStylesheets = () => {
  addStyleSheet("main", chrome.runtime.getURL("css/main.css"));
};

export const initializeExtension = async () => {
  const mobile = mobileProtection(window.navigator);
  const keys = mobile ? [KeyExtensionStatus, "xEnabled"] : xKeys;
  let stopMobile;
  let settings;
  let revision = 0;
  const update = throttle(() => {
    if (settings && window.document?.body?.isConnected) runDynamicFeatures(settings);
  }, 80);
  const observer = new MutationObserver(records => {
    if (!isMutationSkippable(records)) update();
  });

  function disable() {
    settings = undefined;
    observer.disconnect();
    window.removeEventListener("resize", update);
    window.removeEventListener("popstate", update);
    window.removeEventListener("pageshow", update);
    stopDynamicFeatures();
    changeTitleNotifications("on");
    document.head.querySelectorAll('style[id^="mt-style-"], link#mt-main-stylesheet, style#custom-css')
      .forEach(node => node.remove());
  }

  // Read once per settings change, never per scroll or DOM mutation. The
  // latest request wins even if the browser finishes the reads out of order.
  const refresh = async () => {
    const request = ++revision;
    const data = await getStorage(keys);
    if (request !== revision) return;
    if (data[KeyExtensionStatus] === "off" || data.xEnabled === "off") {
      stopMobile?.();
      stopMobile = undefined;
      if (settings) disable();
      return;
    }
    if (mobile) {
      stopMobile ??= startMobileX();
      return;
    }
    if (!settings) {
      addStylesheets();
      observer.observe(document.body, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ["aria-selected", "aria-disabled", "data-pinned-timeline", "data-community-id", "href", "disabled"],
      });
      window.addEventListener("resize", update);
      window.addEventListener("popstate", update);
      window.addEventListener("pageshow", update);
    }
    settings = data;
    applyStaticFeatures(settings);
    runDynamicFeatures(settings, { syncLinks: false });
  };

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !Object.keys(changes).some(key => keys.includes(key))) return;
    return refresh().catch(error => console.error("Unable to refresh Minimal Web", error));
  });
  await refresh();
};
