// SPDX-License-Identifier: MIT
// Match the providers' first notice, never their whole SDK, settings button
// or privacy center. A backdrop only belongs to its own visible notice.
const providers = [
  ["#onetrust-banner-sdk", ".onetrust-pc-dark-filter", "#onetrust-pc-sdk"],
  ["#CybotCookiebotDialog", "#CybotCookiebotDialogBodyUnderlay"],
  ["#didomi-notice, .didomi-popup-notice, .didomi-notice-banner", ".didomi-popup-backdrop", ".didomi-popup-preferences"],
  [".cky-consent-container", ".cky-overlay", ".cky-modal"],
  ["#cookie-law-info-bar", ".cli-modal-backdrop", "#cliSettingsPopup"],
  [".cmplz-cookiebanner"],
  ["#iubenda-cs-banner", ".iubenda-cs-overlay"],
  ["#moove_gdpr_cookie_info_bar, #truste-consent-track, #tarteaucitronAlertBig"],
  [".osano-cm-dialog, .cc-window.cc-banner, .cc-window.cc-floating, .klaro .cookie-notice"],
  ["#cookie-notice, #cookie-banner, #cookie-consent-banner, #cookieBanner, #cookieConsentBanner, #cookieConsent"],
  ["#usercentrics-cmp-ui .uc-banner, #cookiescript_injected, #BorlabsCookieBox"],
  ["#qc-cmp2-ui .qc-cmp2-summary", ".qc-cmp2-backdrop", ".qc-cmp2-publisher-purposes"],
  [".fc-consent-root .fc-cta-consent", ".fc-dialog-overlay", ".fc-preferences-dialog"],
  ['iframe[id^="sp_message_iframe_"][title*="consent message" i][src^="https://"]', ".sp_veil, #sp_veil"],
];
const dialog = '[role="dialog"], [role="alertdialog"], [aria-modal="true"]';
const candidates = [dialog, ".cookie-banner, .cookie-notice, .cookie-consent, .cookie-popup, #cookie-consent",
  '[id*="cookie" i][id*="banner" i], [class*="cookie" i][class*="banner" i]',
  '[id*="cookie" i][id*="notice" i], [class*="cookie" i][class*="notice" i]',
  '[id*="cookie" i][id*="popup" i], [class*="cookie" i][class*="popup" i]',
  '[aria-label*="cookie" i][role="region"], [role="alert"], [aria-label*="cookie" i][role="banner"]',
  ...providers.map(([notice]) => notice)].join(", ");
const preserve = 'dialog, [contenteditable="true"], textarea, select, input:not([type="hidden"], [type="button"], [type="submit"]), [role="switch"], [role="checkbox"]';
// A dialog role can also describe an inline sign-in panel. Only an actual
// modal should retain ownership of the body's scroll lock.
function isModal(node) {
  return node.matches("dialog[open], [aria-modal=true]") ||
    (node.matches(dialog) && ["fixed", "absolute"].includes(node.ownerDocument.defaultView.getComputedStyle(node).position));
}

const controls = 'button, [role="button"], input[type="button"], input[type="submit"]';

// Backdrops and preference panels can appear after the notice.
const related = [candidates, "dialog", ...providers.flatMap(group => group.slice(1))].join(", ");
function visible(node, boundary) {
  for (let current = node; current && current !== boundary; current = current.parentElement) {
    if (current.hidden || current.getAttribute("aria-hidden") === "true" || current.hasAttribute("inert")) return false;
    const css = node.ownerDocument.defaultView.getComputedStyle(current);
    if (css.display === "none" || css.visibility === "hidden") return false;
  }
  return true;
}

function noticeFor(node) {
  if (node.closest("dialog, [hidden], [aria-hidden=true], [inert]") || node.matches("html, body, main, article, a, input, button:not(.fc-cta-consent)")) return;
  const provider = providers.find(([selector]) => node.matches(selector));
  const panel = node.closest('.fc-consent-root, .qc-cmp2-container, [id^="sp_message_container_"]') || node;
  // Generic dialogs need both a cookie message and a clear consent choice.
  // Avoid layout reads in chat windows and unrelated site dialogs.
  const text = (panel.textContent || "").trim().slice(0, 3500);
  if (!provider && !/\bcookies?(?:\b|(?=accept|reject|allow|decline|agree))/i.test(text + " " + (node.getAttribute("aria-label") || ""))) return;
  // Keep active settings forms intact. Some CMPs preload them hidden.
  for (const control of panel.querySelectorAll(preserve)) if (visible(control, panel)) return;
  if (/subscribe (?:now |to |or )|subscription required|pay (?:to|or) |sign (?:up|in) to |log in to /i.test(text)) return;
  for (const item of panel.querySelectorAll(controls)) {
    if (/save (?:my )?(?:choices|preferences|settings)/i.test(item.textContent) && visible(item, panel)) return;
  }
  if (!provider) {
    const choice = [...node.querySelectorAll(controls)].some(button =>
      /^(?:accept|reject|decline|allow|refuse|agree|i agree|akzeptieren|zustimmen|alle akzeptieren|tout accepter|tout refuser|accepter|aceptar|rechazar|accetta|aceitar|akceptuj)\b/i
        .test((button.textContent || button.value || button.getAttribute("aria-label") || "").trim()));
    if (!choice) return;
  }
  return { panel, overlay: provider?.[1], preferences: provider?.[2] };
}

// Preserve inline values and priorities, including changes made by the site
// while a notice is hidden. Never click, dismiss, or write consent state.
function override(node, property, value) {
  const { style } = node;
  const before = style.getPropertyValue(property);
  const priority = style.getPropertyPriority(property);
  style.setProperty(property, value, "important");
  return () => {
    if (style.getPropertyValue(property) !== value || style.getPropertyPriority(property) !== "important") return;
    if (before) style.setProperty(property, before, priority);
    else style.removeProperty(property);
  };
}

export default function applyCookieNotices(doc = document) {
  const view = doc.defaultView;
  // The Guardian has its own exact Sourcepoint frame and scroll rules.
  if (!view || view.location.hostname === "www.theguardian.com") return () => {};
  const tracked = new Set();
  const matches = new Map();
  const hidden = new Map();
  const locks = new Map();
  function sync(dirty) {
    for (const node of dirty) {
      matches.delete(node);
      if (!node.isConnected || !node.matches(related)) {
        tracked.delete(node);
        continue;
      }
      if (node.matches(candidates)) {
        const match = noticeFor(node);
        if (match) matches.set(node, match);
      }
    }
    const targets = new Set();
    for (const { panel, overlay, preferences } of matches.values()) {
      if (!visible(hidden.has(panel) ? panel.parentElement : panel)) continue;
      if (preferences && [...tracked].some(node => node.matches(preferences) && visible(node, panel))) continue;
      targets.add(panel);
      if (overlay) for (const element of tracked) if (element.matches(overlay)) targets.add(element);
    }
    for (const [node, revert] of hidden) {
      if (!targets.has(node)) {
        revert();
        hidden.delete(node);
      }
    }
    for (const node of targets) {
      if (!hidden.has(node) || node.style.display !== "none") hidden.set(node, override(node, "display", "none"));
    }

    // Leave scroll locks owned by an unrelated modal alone.
    const unlock = targets.size > 0 && ![...tracked].some(node =>
      ![...targets].some(panel => panel.contains(node)) && isModal(node) && visible(node));
    for (const [root, revert] of locks) {
      if (!unlock || !root.isConnected || root.style.overflowY !== "auto") {
        revert();
        locks.delete(root);
      }
    }
    if (unlock) for (const root of [doc.documentElement, doc.body]) {
      if (!root || locks.has(root)) continue;
      const css = view.getComputedStyle(root);
      if ((css.overflowY || css.overflow) === "hidden") locks.set(root, override(root, "overflow-y", "auto"));
    }
  }

  function scan(root, dirty) {
    if (root.matches?.(related)) dirty.add(root);
    if (root.firstElementChild) for (const child of root.querySelectorAll(related)) dirty.add(child);
  }
  scan(doc, tracked);
  sync(tracked);
  const observer = new view.MutationObserver(records => {
    // Only inspect new subtrees and changed dialogs. Don't read existing
    // dialog content or scan the document on each unrelated feed update.
    const dirty = new Set();
    let rootLock = false;
    for (const { target, addedNodes, attributeName } of records) {
      for (const node of addedNodes) if (node.nodeType === 1) scan(node, dirty);
      if (attributeName) {
        if (attributeName === "style" && hidden.has(target) && target.style.display === "none") continue;
        if (matches.size && (target === doc.body || target === doc.documentElement)) rootLock = true;
        if (attributeName !== "style" && target.matches(related)) dirty.add(target);
      }
      for (const node of tracked) {
        if (!node.isConnected || node.contains(target) || (attributeName && target.contains(node))) dirty.add(node);
      }
    }
    if (!dirty.size && !rootLock) return;
    for (const node of dirty) tracked.add(node);
    sync(dirty);
  });
  observer.observe(doc, {
    childList: true, subtree: true, attributes: true,
    attributeFilter: ["role", "aria-modal", "aria-hidden", "hidden", "inert", "id", "title", "src", "open", "style", "class"],
  });
  return () => {
    observer.disconnect();
    for (const revert of hidden.values()) revert();
    for (const revert of locks.values()) revert();
    hidden.clear();
    locks.clear();
    tracked.clear();
    matches.clear();
  };
}
