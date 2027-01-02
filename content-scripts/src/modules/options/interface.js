import selectors from "../../selectors";
import addStyles, { removeStyles } from "../utilities/addStyles";

const sidebarComposeIconPath =
  "M23 3c-6.62-.1-10.38 2.421-13.05 6.03C7.29 12.61 6 17.331 6 22h2c0-1.007.07-2.012.19-3H12c4.1 0 7.48-3.082 7.94-7.054C22.79 10.147 23.17 6.359 23 3zm-7 8h-1.5v2H16c.63-.016 1.2-.08 1.72-.188C16.95 15.24 14.68 17 12 17H8.55c.57-2.512 1.57-4.851 3-6.78 2.16-2.912 5.29-4.911 9.45-5.187C20.95 8.079 19.9 11 16 11zM4 9V6H1V4h3V1h2v3h3v2H6v3H4z";
const sidebarComposeIconUrl = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${sidebarComposeIconPath}"/></svg>`
)}")`;
const sidebarTweetButtonContentSelector = `${selectors.tweetButton} > div[dir="ltr"]`;
const sidebarNavHoverContainerSelector = `${selectors.leftSidebar} > div > div > div > div:nth-child(2):has(${selectors.leftSidebarLinks}:hover)`;

const getSidebarTweetButtonLabelStyles = (navigationButtonsLabels) => {
  const iconOnlyStyles = `
    ${selectors.tweetButton} {
      width: 52px;
      min-width: 52px;
      height: 52px;
      padding: 0;
      border-radius: 9999px;
    }

    ${sidebarTweetButtonContentSelector}::after {
      opacity: 0;
      width: 0;
      margin-left: 0;
    }
  `;

  const expandedStyles = `
    ${selectors.tweetButton} {
      width: auto;
      min-width: 0;
      height: 52px;
      padding: 0 24px;
      border-radius: 9999px;
    }

    ${sidebarTweetButtonContentSelector}::after {
      opacity: 1;
      width: auto;
      margin-left: 12px;
    }
  `;

  switch (navigationButtonsLabels) {
    case "always":
      return expandedStyles;

    case "hover":
      return `
        ${iconOnlyStyles}

        ${sidebarNavHoverContainerSelector} ${selectors.tweetButton} {
          width: auto;
          min-width: 0;
          padding: 0 24px;
        }

        ${sidebarNavHoverContainerSelector} ${sidebarTweetButtonContentSelector}::after {
          opacity: 1;
          width: auto;
          margin-left: 12px;
        }
      `;

    case "never":
    default:
      return iconOnlyStyles;
  }
};

let titleObserver;
let titleSetting;
let titleDocument;
let suppressedTitle;
let suppressedIcon;
const stripTitleCount = () => {
  const title = document.title;
  const clean = title.replace(/^(?:\(\d+\)\s*)+/, "");
  // X can restore its numbered title from its own observer. Writing the same
  // replacement again would keep both observers running before the next paint.
  if (clean !== title && title !== suppressedTitle?.original) {
    suppressedTitle = { original: title, clean };
    document.title = clean;
  }
  const favicon = document.querySelector('link[rel~="icon"]');
  if (favicon?.href.includes("-pip.2") && favicon.href !== suppressedIcon?.original) {
    const clean = favicon.href.replace("-pip.2", "");
    suppressedIcon = { favicon, original: favicon.href, clean };
    favicon.href = clean;
  }
};

export const changeTitleNotifications = (setting) => {
  if (setting === undefined || (titleDocument === document && titleSetting === setting)) return;
  titleObserver?.disconnect();
  titleObserver = undefined;
  if (titleDocument !== document || setting === "off") suppressedTitle = suppressedIcon = undefined;
  titleDocument = document;
  titleSetting = setting;
  if (setting === "on") {
    if (suppressedTitle && document.title === suppressedTitle.clean) document.title = suppressedTitle.original;
    if (suppressedIcon && suppressedIcon.favicon.href === suppressedIcon.clean) {
      suppressedIcon.favicon.href = suppressedIcon.original;
    }
    suppressedTitle = suppressedIcon = undefined;
    return;
  }
  stripTitleCount();
  titleObserver = new MutationObserver(stripTitleCount);
  titleObserver.observe(document.head, { subtree: true, characterData: true, childList: true, attributes: true, attributeFilter: ["href"] });
};

// Function to change to Inter Font
export const changeInterFont = (interFont) => {
  switch (interFont) {
    case "on":
      addStyles(
        "interFont",
        `
        @font-face {
          font-family: 'Inter';
          font-display: swap;
          src: url('${chrome.runtime.getURL("fonts/inter-subset.woff2")}') format('woff2');
        }

        body, button, div, span, input, textarea {
          font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important;
        }
        `
      );
      break;

    case "off":
      removeStyles("interFont");
      break;
  }
};

// Function to change Post button
export const changeTweetButton = (tweetButton) => {
  switch (tweetButton) {
    case "off":
      addStyles(
        "tweetButton",
        `
        ${selectors.tweetButton}, ${selectors.currentPost} {
          display: none !important;
        }
        `
      );
      break;

    case "on":
      removeStyles("tweetButton");
      break;
  }
};

export const changeTweetButtonPosition = (tweetButtonPosition, labelsSetting) => {

  switch (tweetButtonPosition) {
    case "sidebar":
      addStyles(
        "tweetButtonPosition",
        `
        @media only screen and (min-width: 1000px) {
          ${selectors.tweetButton} {
            position: static;
            right: auto;
            bottom: auto;
            align-self: flex-start;
          }

          ${sidebarTweetButtonContentSelector} {
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 0;
          }

          ${sidebarTweetButtonContentSelector} > * {
            display: none !important;
          }

          ${sidebarTweetButtonContentSelector}::before {
            content: "";
            display: block;
            width: 24px;
            height: 24px;
            flex: none;
            background-color: currentColor;
            -webkit-mask-image: ${sidebarComposeIconUrl};
            -webkit-mask-repeat: no-repeat;
            -webkit-mask-position: center;
            -webkit-mask-size: contain;
            mask-image: ${sidebarComposeIconUrl};
            mask-repeat: no-repeat;
            mask-position: center;
            mask-size: contain;
          }

          ${sidebarTweetButtonContentSelector}::after {
            content: "Post";
            display: inline;
            opacity: 0;
            width: 0;
            overflow: hidden;
            margin-left: 0;
            white-space: nowrap;
            font: inherit;
            font-size: 15px;
          }

          ${getSidebarTweetButtonLabelStyles(labelsSetting)}
        }

        @media only screen and (min-width: 1000px) and (max-width: 1264px) {
          ${selectors.tweetButton} {
            align-self: center;
          }
        }
        `
      );
      break;

    case "floating":
      addStyles(
        "tweetButtonPosition",
        `
        @media (min-width: 640px) {
          ${selectors.currentPost} {
            --x-sidebar-expanded: 0 !important;
            position: fixed !important;
            inset-inline-end: 16px;
            bottom: clamp(24px, calc(100vh - 64px), var(--mt-post-bottom, 24px));
            width: 48px !important;
            height: 48px !important;
            z-index: 20;
          }
        }
        @media only screen and (min-width: 1000px) {
          ${selectors.accountSwitcherButton} {
            bottom: 12px;
          }

          ${selectors.tweetButton} {
            position: fixed;
            right: 16px;
            bottom: 24px;
          }

          ${selectors.leftSidebar} > div > div > div {
            overflow: visible; /* Safari overflow issue: https://bugs.webkit.org/show_bug.cgi?id=160953 */
          }
        }
        `
      );
      break;
  }
};

// Hide minimized launchers only. Opening a conversation or asking Grok
// about a post must always reveal the active window.
export const changeDock = (grok, chat) => {
  const closed = `${selectors.dockWindow}[data-closed]`;
  const visible = [];
  for (const [id, state, launcher, icon] of [
    ["grokDock", grok, selectors.grokLauncher, "icon-logo-grok"],
    ["chatDock", chat, selectors.chatLauncher, "icon-chat"],
  ]) {
    const iconLauncher = `[data-slot="xds-dock-launcher"] [data-icon="${icon}"]`;
    if (state === "on") {
      addStyles(id, `${closed}:has(${launcher}, ${iconLauncher}) { display: none !important; }`);
    } else if (state === "off") {
      removeStyles(id);
      visible.push(`:has(${closed} ${launcher}, ${closed} ${iconLauncher})`);
    }
  }
  // X stacks minimized launchers. Reserve a slot only while each visible
  // launcher is present, and keep the 48px Post button inside short windows.
  if (!visible.length) return removeStyles("postOffset");
  const single = visible.map(condition => "body" + condition).join(", ");
  const stacked = visible.length === 2 ? `body${visible.join("")} { --mt-post-bottom: 164px; }` : "";
  addStyles("postOffset", `${single} { --mt-post-bottom: 96px; } ${stacked}`);
};

export const changeHideSearchBar = (setting) => {
  if (setting === "on") removeStyles("searchBar");
  if (setting === "off") addStyles("searchBar", `
    ${selectors.searchBox}, ${selectors.currentSearch} { display: none !important; }
    @media (min-width: 1265px) {
      ${selectors.rightSidebar} section[aria-labelledby^="accessible-list-"],
      .mt-recentMedia-photoGrid { top: 12px !important; }
    }
  `);
};

export const changeTransparentSearchBar = (setting) => {
  if (setting === "off") removeStyles("transparentSearch");
  if (setting === "on") addStyles("transparentSearch", `
    ${selectors.searchBox} > div:first-child > div,
    ${selectors.currentSearch} [data-slot="xds-combobox-input-group"] {
      background-color: transparent !important;
    }
  `);
};
