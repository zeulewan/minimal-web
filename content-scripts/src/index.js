import { siteForHost } from "../../sites";
import { KeyExtensionStatus, defaultPreferences } from "../../storage-keys";
import { initializeExtension } from "./modules/initialize";
import { getStorage } from "./modules/utilities/storage";
import throttle from "./modules/utilities/throttle";
import applyFacebook from "./sites/facebook";
import applyGuardian from "./sites/guardian";
import applyPlayback from "./sites/playback";
import applyYouTube from "./sites/youtube";

// Keep X settings, including custom CSS, isolated from other sites.
async function start(site = siteForHost(window.location.hostname)) {
  if (!site) return;
  // The popup can select the right settings without requesting browsing history.
  chrome.runtime.onMessage?.addListener((message, _sender, respond) => {
    if (message === "minimal-web:site") respond({ site, host: window.location.hostname });
  });
  if (site === "x") return initializeExtension();

  const keys = site === "web" ? [KeyExtensionStatus, "filterState"] :
    [KeyExtensionStatus, ...Object.keys(defaultPreferences).filter(key => key.startsWith(site))];
  let revision = 0;
  let cleanup;
  let playback, playbackKey;
  async function refresh() {
    const request = ++revision;
    const settings = await getStorage(keys);
    if (request !== revision) return;
    cleanup?.();
    cleanup = undefined;
    if (site === "youtube") {
      const next = [settings[KeyExtensionStatus], settings.youtubeEnabled, settings.youtubeSpeed, settings.youtubeSponsorBlock].join(":");
      if (playbackKey !== next) {
        playback?.();
        playback = applyPlayback(settings);
        playbackKey = next;
      }
    }
    if (settings[KeyExtensionStatus] === "off" || settings[site + "Enabled"] === "off") return;
    if (site === "web") {
      cleanup = applyGuardian(settings.filterState?.cookiePausedSites ?? settings.filterState?.pausedSites);
      return;
    }
    if (site === "youtube") {
      cleanup = applyYouTube(settings);
      return;
    }
    let active = true;
    const update = throttle(() => {
      if (active && window.document?.body) applyFacebook(settings);
    }, 160);
    const observer = new MutationObserver(update);
    applyFacebook(settings);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("popstate", update);
    cleanup = () => {
      active = false;
      observer.disconnect();
      window.removeEventListener("popstate", update);
      applyFacebook({ extensionStatus: "off" });
    };
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && keys.some(key => key in changes)) return refresh().catch(reportError);
  });
  await refresh();
}

const reportError = error => console.error("Unable to apply Minimal Web settings", error);
start().catch(reportError);
