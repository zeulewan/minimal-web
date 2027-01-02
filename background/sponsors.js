// SPDX-License-Identifier: MIT
// Read-only SponsorBlock API. Segment data © SponsorBlock contributors, CC BY-NC-SA 4.0.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const { runtime, storage } = api;
  const maxSize = 512 * 1024;
  const inFlight = new Map();

  async function allowed() {
    const prefs = await storage.local.get(["extensionStatus", "youtubeEnabled", "youtubeSponsorBlock"]);
    const firefox = runtime.getURL("").startsWith("moz-extension:");
    // Firefox requires a saved opt-in as well as native data collection consent.
    const enabled = prefs.youtubeSponsorBlock ?? (firefox ? "off" : "on");
    if (prefs.extensionStatus === "off" || prefs.youtubeEnabled === "off" || enabled !== "on") return false;
    if (firefox) {
      const { data_collection: granted } = await api.permissions.getAll();
      return ["websiteContent", "browsingActivity"].every(type => granted?.includes(type));
    }
    return true;
  }

  function validRequest(sender, id) {
    if ((sender.id && sender.id !== runtime.id) || typeof id !== "string" || !/^[\w-]{11}$/.test(id)) return false;
    try {
      const url = new URL(sender.url || sender.tab?.url);
      return url.protocol === "https:" && ["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname) &&
        url.pathname === "/watch" && url.searchParams.get("v") === id;
    } catch {
      return false;
    }
  }

  async function read(response) {
    if (!response.ok || Number(response.headers.get("content-length")) > maxSize) return [];
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let bytes = 0, text = "";
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > maxSize) return [];
        text += decoder.decode(value, { stream: true });
      }
      return JSON.parse(text + decoder.decode());
    } finally {
      await reader.cancel().catch(() => {});
    }
  }

  async function lookup(id) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id));
    if (!await allowed()) return [];
    // SponsorBlock recommends four hex digits. Match the full ID only on device.
    const prefix = new DataView(digest).getUint16(0).toString(16).padStart(4, "0");
    const result = await read(await fetch("https://sponsor.ajay.app/api/skipSegments/" + prefix + "?category=sponsor&actionType=skip", {
      credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(8000),
    }));
    const entries = Array.isArray(result) && result.find(item => item?.videoID === id)?.segments;
    if (!Array.isArray(entries) || !await allowed()) return [];
    return entries.filter(item => item?.category === "sponsor" && item.actionType === "skip" &&
      Array.isArray(item.segment) && item.segment.length === 2 && item.segment.every(Number.isFinite) &&
      item.segment[0] >= 0 && item.segment[1] > item.segment[0] &&
      Number.isFinite(item.videoDuration) && item.videoDuration >= 0)
      .slice(0, 64).map(item => [...item.segment, item.videoDuration]);
  }

  runtime.onMessage.addListener((message, sender, respond) => {
    if (message?.type !== "minimal-web:sponsors") return;
    const id = message.videoId;
    if (!validRequest(sender, id)) { respond([]); return; }
    if (!inFlight.has(id)) {
      inFlight.set(id, lookup(id).catch(() => []).finally(() => inFlight.delete(id)));
    }
    inFlight.get(id).then(respond);
    return true;
  });
})();
