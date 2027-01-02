import addStyles, { removeStyles } from "../modules/utilities/addStyles";

// Sourcepoint inserts the first consent message asynchronously. Match only
// that frame. Do not click a consent choice or hide other Guardian dialogs.
const container = '[id^="sp_message_container_"]';
const frame = 'iframe[id^="sp_message_iframe_"][title="The Guardian consent message" i][src^="https://sourcepoint.theguardian.com/"]';
const notice = `${container} ${frame}`;

export default function applyGuardian(pausedSites = []) {
  const { hostname } = window.location;
  if (pausedSites.some(domain => hostname === domain || hostname.endsWith("." + domain))) return;
  addStyles("guardian", `
    ${container}:has(${frame}), body:has(${notice}) > :is(.sp_veil, #sp_veil) {
      display: none !important;
    }
    html.sp-message-open:has(${notice}) {
      height: auto !important;
      width: auto !important;
      overflow-y: auto !important;
    }
    html.sp-message-open:has(${notice}) body {
      position: static !important;
      overflow: visible !important;
      margin-top: 0 !important;
    }
  `);
  return () => removeStyles("guardian");
}
