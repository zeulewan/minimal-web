import assert from "node:assert/strict";
import test from "node:test";
import { safariManifest } from "../scripts/safari-manifest.js";

test("Safari has a short App Store description and keeps the Firefox popup and permissions", () => {
  const firefox = {
    description: "x".repeat(114),
    browser_specific_settings: { gecko: {} },
    options_ui: { page: "index.html", open_in_tab: true },
    browser_action: { default_popup: "index.html" },
    permissions: ["storage"],
  };
  const safari = safariManifest(firefox);
  assert.equal(typeof safari.description, "string");
  assert.ok(safari.description.trim().length > 0 && safari.description.length <= 112);
  assert.equal("browser_specific_settings" in safari, false);
  assert.deepEqual(safari.options_ui, { page: "index.html" });
  assert.deepEqual(safari.browser_action, firefox.browser_action);
  assert.deepEqual(safari.permissions, firefox.permissions);
  assert.equal(firefox.description.length, 114);
  assert.equal(firefox.options_ui.open_in_tab, true);
});
