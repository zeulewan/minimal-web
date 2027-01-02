// SPDX-License-Identifier: MIT
(() => {
  const required = ["websiteContent", "browsingActivity"];
  const { permissions, runtime, storage } = browser;

  async function allowed() {
    try {
      const { data_collection } = await permissions.getAll();
      return Array.isArray(data_collection) && required.every(type => data_collection.includes(type));
    } catch {
      return false;
    }
  }

  runtime.onMessage.addListener((message, sender) => {
    if (message === "minimal-web:stills-allowed" && sender.id === runtime.id) return allowed();
  });

  // Changing the stored selection stops the renderer on all open YouTube
  // tabs through their existing storage listener, and updates open settings.
  async function resetStills() {
    const { youtubeThumbnails } = await storage.local.get("youtubeThumbnails");
    if (youtubeThumbnails === "random") await storage.local.set({ youtubeThumbnails: "original" });
  }
  permissions.onRemoved.addListener(({ data_collection }) => {
    if (data_collection?.some(type => required.includes(type))) return resetStills();
  });
  async function checkSavedMode() {
    if (!await allowed()) await resetStills();
  }
  runtime.onStartup.addListener(checkSavedMode);
  runtime.onInstalled.addListener(checkSavedMode);
})();
