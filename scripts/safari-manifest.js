// Safari uses the MV2 popup, without Firefox metadata or open_in_tab.
export function safariManifest({ browser_specific_settings, options_ui, ...manifest }) {
  const description = "Choose your feeds on X, YouTube and Facebook. Optional ad and tracker blocking.";
  if (description.length > 112) {
    throw new Error("Safari extension descriptions must be 112 characters or fewer.");
  }
  return { ...manifest, description, options_ui: { page: options_ui.page } };
}
