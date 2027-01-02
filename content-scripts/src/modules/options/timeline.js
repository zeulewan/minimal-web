import { KeyHideCommunityTabs, KeyHideForYouTimeline, KeyHidePinnedTabs } from "../../../../storage-keys";
import { isHomePage } from "../utilities/routes";
import selectors from "../../selectors";
import addStyles, { removeStyles } from "../utilities/addStyles";

function toggleStyle(id, setting, css) {
  if (setting === "on") addStyles(id, css);
  if (setting === "off") removeStyles(id);
}

export const changeTimelineWidth = (width) => {
  if (![600, 650, 700, 750, 800].includes(width)) return;
  // X sizes the enclosing grid and the nested timeline independently. Keep
  // both in sync, reserving space for the compact navigation at higher zoom.
  addStyles("timelineWidth", `
    @media (min-width: 700px) {
      [data-app-frame] {
        --x-main-column-width: min(${width}px, calc(100vw - 96px)) !important;
        --x-timeline-max-width: var(--x-main-column-width) !important;
      }
    }
    @media (min-width: 988px) {
      ${selectors.mainColumn} { width: ${width}px; max-width: ${width}px; }
    }
  `);
};

// Keep the dimensions X uses to position its virtualized rows.
export const changeTimelineBorders = (setting) => toggleStyle("timelineBorders", setting, `
  ${selectors.feedColumn} { border-inline-color: transparent !important; }
`);

export const changeTweetBorders = (setting) => toggleStyle("tweetBorders", setting, `
  ${selectors.feedItem} { border-bottom-color: transparent !important; }
  ${selectors.mainWrapper} section > div > div > div > div[role="separator"] {
    display: none !important;
  }
  ${selectors.mainColumn} > div > div:empty { background: transparent; }
`);

export const changeStickyHeader = (setting) => {
  if (setting === "on") removeStyles("stickyHeader");
  if (setting === "off") addStyles("stickyHeader", `
    ${selectors.feedHeader}, ${selectors.topHeader} { position: static !important; }
  `);
};

export const changePromotedPosts = (setting) => toggleStyle("removePromotedPosts", setting, `
  ${selectors.promotedPost} { display: none !important; }
`);

export const changeTopicsToFollow = (setting) => toggleStyle("removeTopicsToFollow", setting, `
  ${selectors.topicSuggestions} { display: none !important; }
`);

export const changeTimelineTabs = (setting) => toggleStyle("removeTimelineTabs", isHomePage() ? setting : "off", `
  ${selectors.timelineTabs} { display: none !important; }
`);

// Keep the native composer in place. Focus and blur work without inspecting
// drafts, intercepting keyboard shortcuts, or moving virtualized feed rows.
const writerTargets = [
  selectors.currentRail, selectors.currentAside, selectors.leftSidebar,
  selectors.rightSidebar, `${selectors.rightSidebar} section`, selectors.searchBox,
  selectors.feedHeader, selectors.feedItem,
  `${selectors.mainColumn} [data-testid="ScrollSnap-List"]`,
  `${selectors.mainColumn} [data-testid="tweet"]`,
].map(target => `body:has(${selectors.homeEditor}) ${target}`).join(",\n");

export const changeWriterMode = setting => toggleStyle("writerMode", isHomePage() ? setting : "off",
  `${writerTargets} { visibility: hidden !important; }`);

const sidebarPanel = (target) => `
  @media (min-width: 1265px) {
    ${target} {
      visibility: visible;
      position: fixed;
      right: 16px;
      top: 70px;
      width: 300px;
      max-height: 78vh;
      overflow: auto;
      border-radius: 16px;
      background-color: Canvas;
    }
    ${selectors.mainColumn} { transform: translateX(-64px); }
  }
`;

export const changeRecentMedia = (setting) => {
  if (setting === undefined) return;
  const profile = setting === "on" && document.querySelector('meta[content*="://user?screen_name="]');
  const grid = profile && document.querySelector(
    `${selectors.rightSidebar} [aria-label][tabindex="0"] [style*="padding-bottom: 56.25%"]`
  )?.parentElement;
  const previous = document.querySelector(".mt-recentMedia-photoGrid");
  if (previous && previous !== grid) previous.classList.remove("mt-recentMedia-photoGrid");
  if (!grid) return removeStyles("recentMedia");
  if (grid !== previous) grid.classList.add("mt-recentMedia-photoGrid");
  addStyles("recentMedia", sidebarPanel(".mt-recentMedia-photoGrid"));
};

export const changeTrendsHomeTimeline = (setting) => toggleStyle(
  "trendsHomeTimeline",
  isHomePage() ? setting : "off",
  sidebarPanel(`${selectors.rightSidebar} section[aria-labelledby^="accessible-list-"]`)
);

// Prefer stable feed IDs, then same-site Home links on the older client.
// A pinned list can be named "Following" or "For you" in any position.
export function homeFeeds(list = document.querySelector(selectors.homeTimelineTablist)) {
  if (!list) return {};
  if (list.querySelector("[data-pinned-timeline]")) {
    return {
      list,
      following: list.querySelector(selectors.pinnedFollowing) ?? list.querySelector('[role="tab"][data-pinned-timeline="following"]'),
      forYou: list.querySelector(selectors.pinnedForYou) ?? list.querySelector('[role="tab"][data-pinned-timeline="for-you"]'),
    };
  }
  const feeds = { list };
  for (const tab of list.querySelectorAll('[role="tab"]')) {
    const link = tab.matches("a[href]") ? tab : tab.querySelector("a[href]");
    if (link) {
      let url;
      try {
        url = new URL(link.href, window.location.origin);
      } catch {
        continue;
      }
      if (url.origin !== window.location.origin || !/^\/home\/?$/.test(url.pathname)) continue;
      const feed = url.searchParams.get("f");
      if (["live", "following"].includes(feed)) feeds.following = tab;
      if (["for_you", "foryou"].includes(feed)) feeds.forYou = tab;
      if (feed) continue;
    }
    const label = tab.textContent.trim().toLowerCase();
    if (label === "following") feeds.following ??= tab;
    if (label === "for you") feeds.forYou ??= tab;
  }
  return feeds;
}

const selected = (tab) => tab?.getAttribute("aria-selected") === "true";
const available = (tab) => tab && !tab.matches(':disabled, [aria-disabled="true"]');

// Multiple preferences can run together before X finishes switching tabs.
// Ignore duplicate requests, but allow a retry after a slow or missed click.
let pendingSwitch;
function openFollowing(tab) {
  if (selected(tab)) return;
  const time = Date.now();
  if (pendingSwitch?.tab === tab && time - pendingSwitch.time < 1000) return;
  pendingSwitch = { tab, time };
  tab.click();
}

// Switching is a Home entry preference. Later mutations and settings changes
// must not keep sending the user back from a feed they selected themselves.
let openedHome;
export const changeFollowingTimeline = (setting) => {
  if (!isHomePage() || setting === "off") {
    if (openedHome) pendingSwitch = undefined;
    openedHome = undefined;
    return;
  }
  if (setting !== "on" || openedHome === document) return;
  const { following } = homeFeeds();
  if (!available(following)) return;
  openedHome = document;
  openFollowing(following);
};

// Some X clients expose only an opaque ID for both lists and communities.
// Never infer the type from a custom name or the position in the tab strip.
function communityTab(tab) {
  // A list name can also be used as its accessible label.
  if (tab.matches(selectors.pinnedList) || tab.querySelector(selectors.pinnedList)) return false;
  if (tab.matches(selectors.pinnedCommunity) || tab.querySelector(selectors.pinnedCommunity)) return true;
  return !tab.hasAttribute("data-pinned-timeline") && !tab.matches("a[href]") &&
    !tab.querySelector("a[href]") && /^your communities$/i.test(tab.textContent.trim());
}

let hiddenHomeTabs = new Set();
export const changeHomeTabVisibility = (data = {}) => {
  const hideForYou = data[KeyHideForYouTimeline] === "on";
  const hideCommunities = data[KeyHideCommunityTabs] === "on";
  const hidePinned = data[KeyHidePinnedTabs] === "on";
  const enabled = hideForYou || hideCommunities || hidePinned;
  const { list, following, forYou } = enabled && isHomePage() ? homeFeeds() : {};
  const tabs = [];
  if (hideForYou && forYou) tabs.push(forYou);
  if ((hideCommunities || hidePinned) && following) {
    const modern = following.hasAttribute("data-pinned-timeline");
    const selector = modern ? "button[data-pinned-timeline]" : '[role="tab"]';
    for (const tab of list.querySelectorAll(selector)) {
      if (tab === following || tab === forYou) continue;
      if (hidePinned || communityTab(tab)) tabs.push(tab);
    }
  }

  // Keep the active tab visible until X actually switches away.
  if (tabs.some(selected) && available(following)) openFollowing(following);
  if (!tabs.some(selected)) pendingSwitch = undefined;
  const targets = new Set();
  for (const tab of tabs) {
    if (!selected(tab) && tab.isConnected) {
      const parent = tab.parentElement;
      targets.add(parent.matches('[role="presentation"]') && parent.childElementCount === 1 ? parent : tab);
    }
  }
  for (const node of hiddenHomeTabs) {
    if (!targets.has(node)) node.classList.remove("mt-hidden-home-tab");
  }
  for (const node of targets) {
    if (!node.classList.contains("mt-hidden-home-tab")) node.classList.add("mt-hidden-home-tab");
  }
  hiddenHomeTabs = targets;
  if (!targets.size) return removeStyles("hiddenHomeTabs");
  addStyles("hiddenHomeTabs", ".mt-hidden-home-tab { display: none !important; }");
};

let grokDocument;
let grokObserver;
let observedGrokHeader;
let pendingGrokOpen = false;
const enableGrokDrawer = () => {
  const drawer = document.querySelector(selectors.grokDrawer);
  if (drawer) {
    drawer.classList.add("mt-grok-drawer-enabled");
    pendingGrokOpen = false;
  }
};
const onGrokClick = (event) => {
  const button = event.target.closest?.("button");
  if (!button || !(button.matches(selectors.grokAction) ||
      button.querySelector(selectors.grokIcon) || button.querySelector(selectors.grokSvg))) return;
  pendingGrokOpen = true;
  enableGrokDrawer();
};

export const enableGrokDrawerOnGrokButtonClick = (setting) => {
  if (setting === undefined) return;
  if (setting !== "on" || grokDocument !== document) {
    grokDocument?.removeEventListener("click", onGrokClick, true);
    grokDocument?.querySelector(selectors.grokDrawer)?.classList.remove("mt-grok-drawer-enabled");
    grokDocument = undefined;
    grokObserver?.disconnect();
    grokObserver = undefined;
    observedGrokHeader = undefined;
    pendingGrokOpen = false;
  }
  if (setting !== "on") return;
  if (!grokDocument) {
    grokDocument = document;
    document.addEventListener("click", onGrokClick, true);
  }
  if (pendingGrokOpen) enableGrokDrawer();
  const header = document.querySelector(selectors.grokDrawerHeader);
  if (header === observedGrokHeader) return;
  grokObserver?.disconnect();
  observedGrokHeader = header;
  if (!header || typeof ResizeObserver === "undefined") return;
  grokObserver = new ResizeObserver(([entry]) => {
    if (entry.target.children.length === 1 && entry.target.firstElementChild.tagName === "BUTTON") {
      document.querySelector(selectors.grokDrawer)?.classList.remove("mt-grok-drawer-enabled");
    }
  });
  grokObserver.observe(header);
};
