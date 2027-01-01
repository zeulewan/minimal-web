// Safari uses the MV2 popup, without Firefox metadata or open_in_tab.
export function safariManifest({ browser_specific_settings, options_ui, ...manifest }) {
  const description = "Hide recommendations and choose your feed on X, YouTube and Facebook.";
  if (description.length > 112) {
    throw new Error("Safari extension descriptions must be 112 characters or fewer.");
  }
  return { ...manifest, description, options_ui: { page: options_ui.page } };
}
