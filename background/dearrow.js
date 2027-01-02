// SPDX-License-Identifier: MIT
// DeArrow contributors' title data is licensed separately under CC BY-NC-SA 4.0.
// This classic script runs in an MV2 event page or an MV3 service worker.
// The only fetches resolve to the extension's own packaged JSON files.
(() => {
  const runtime = globalThis.chrome?.runtime ?? globalThis.browser.runtime;
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const buckets = new Map();
  let queue = Promise.resolve();
  let warned = false;

  async function loadBucket(index) {
    if (buckets.has(index)) {
      const hit = buckets.get(index);
      buckets.delete(index);
      buckets.set(index, hit);
      return hit;
    }
    const file = `data/dearrow/${String(index).padStart(2, "0")}.json`;
    let data;
    try {
      const response = await fetch(runtime.getURL(file));
      if (!response.ok) throw new Error("No data");
      data = await response.json();
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid data");
    } catch {
      if (!warned) console.warn("Minimal Web: some offline DeArrow data is unavailable. Keeping original titles.");
      warned = true;
      // A transient package read failure shouldn't poison later lookups.
      return {};
    }
    // Keep only four decoded buckets, even when scrolling a long mobile feed.
    if (buckets.size >= 4) buckets.delete(buckets.keys().next().value);
    buckets.set(index, data);
    return data;
  }

  async function lookup(ids) {
    const groups = new Map();
    for (const id of ids) {
      const index = alphabet.indexOf(id[0]);
      if (!groups.has(index)) groups.set(index, []);
      groups.get(index).push(id);
    }
    const titles = {};
    for (const [index, group] of groups) {
      const data = await loadBucket(index);
      for (const id of group) {
        const title = data[id];
        if (typeof title === "string" && title.trim() && title.length <= 500) titles[id] = title;
      }
    }
    return titles;
  }

  runtime.onMessage.addListener((message, sender, respond) => {
    if (message?.type !== "minimal-web:dearrow" || (sender?.id && sender.id !== runtime.id)) return;
    const ids = message.ids;
    if (!Array.isArray(ids) || !ids.length || ids.length > 64 ||
        !ids.every(id => typeof id === "string" && /^[a-zA-Z0-9_-]{11}$/.test(id))) return;
    // Serialize batches from multiple tabs so there is only one parse in flight.
    const result = queue.then(() => lookup(ids));
    queue = result.then(() => {}, () => {});
    result.then(respond, () => respond({}));
    return true;
  });
})();
