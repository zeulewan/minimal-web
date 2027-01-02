// SPDX-License-Identifier: MIT
import applyThumbnails from "../content-scripts/src/sites/youtubeThumbnails.js";

// Firefox content scripts cannot access browser.permissions. Check with the
// extension's background page before starting any YouTube still requests.
export default function firefoxThumbnails(settings, doc) {
  if (settings.youtubeThumbnails !== "random") return applyThumbnails(settings, doc);
  const view = doc.defaultView;
  let revision = 0;
  let cleanup;
  function stop() {
    revision++;
    cleanup?.();
    cleanup = undefined;
  }
  async function check() {
    stop();
    const request = revision;
    let allowed;
    try {
      allowed = await browser.runtime.sendMessage("minimal-web:stills-allowed");
    } catch {
      return; // A missing or stopped event page must never enable requests.
    }
    if (request === revision && allowed === true) cleanup = applyThumbnails(settings, doc);
  }
  function resume(event) {
    if (event.persisted) check();
  }
  // A suspended back/forward cache entry can miss revocation events.
  view.addEventListener("pagehide", stop);
  view.addEventListener("pageshow", resume);
  check();
  return () => {
    stop();
    view.removeEventListener("pagehide", stop);
    view.removeEventListener("pageshow", resume);
  };
}
