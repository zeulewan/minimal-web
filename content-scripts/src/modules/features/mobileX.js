import { lockMobileVideo, mobileVideoStyles } from "./mobileXVideo";
import selectors from "../../selectors";
import { changeTitleNotifications } from "../options/interface";
import { homeFeeds } from "../options/timeline";
import addStyles, { removeStyles } from "../utilities/addStyles";
import { isHomePage } from "../utilities/routes";
import throttle from "../utilities/throttle";

const homeTabs = [
  selectors.homeTimelineTablist,
  'main header[data-page-header] [role="tablist"]',
  'main [data-testid="ScrollSnap-List"][role="tablist"]',
  'main [role="tablist"]:has([data-pinned-timeline])',
  'main [role="tablist"]:has(a[href^="/home?f="])',
  'main nav [role="tablist"]:has([role="tab"][href="/home"])',
].join(", ");

// Hide entry points, never a post's links, the Back button or an open editor.
const mobileStyles = `
  ${mobileVideoStyles}
  ${selectors.currentRail}, ${selectors.currentAside}, ${selectors.rightSidebar},
  ${selectors.promotedPost}, ${selectors.topicSuggestions},
  [data-testid="BottomBar"], [data-testid="AppTabBar"], [data-testid^="AppTabBar_"],
  nav[aria-label="Primary"], nav:has(a[href="/home"]):has(a[href="/notifications"], a[href="/messages"], a[href="/i/chat"]),
  header[role="banner"]:has(nav[role="navigation"]),
  a[aria-label="X"][href="/home"]:not(article *, [role="article"] *),
  [data-testid="DashButton_ProfileIcon_Link"],
  [data-testid="SideNav_NewTweet_Button"], [data-testid="FloatingActionButton"],
  [data-testid^="FloatingActionButton_"], button[data-compose-fab],
  :is(a[href="/compose/post"], a[href="/compose/tweet"]):not(article *, [role="article"] *, [role="dialog"] *, [role="menu"] *),
  [data-slot="xds-dock-launcher"], [data-slot="xds-dock-window"][data-closed],
  :is(${selectors.grokDrawer}, ${selectors.messagesDrawer}, ${selectors.messagesDrawerLegacy}):not(:has([contenteditable="true"], textarea)) {
    display: none !important;
  }
`;

const homeStyles = `
  ${homeTabs}, main header[data-page-header]:has([role="tablist"]),
  header[role="banner"]:has(a[href="/home"][aria-label="X"]) {
    display: none !important;
  }
`;
const waitingStyles = `
  main :is(article, [role="article"], [data-testid="tweet"], li[data-index]):not([role="dialog"] *) {
    visibility: hidden !important;
  }
`;
function selected(tab) {
  if (tab?.hasAttribute("aria-selected")) return tab.getAttribute("aria-selected") === "true";
  return tab?.matches('[aria-current="page"], [data-state="active"]');
}

export function startMobileX() {
  const unlockVideo = lockMobileVideo();
  let active = true;
  let pending;
  let timer;
  let attempts = 0;
  function clearSwitch() {
    clearTimeout(timer);
    timer = undefined;
    pending = undefined;
    attempts = 0;
  }

  function sync() {
    if (!active || !window.document?.body?.isConnected) return;
    if (!isHomePage()) {
      clearSwitch();
      removeStyles("mobileXHome");
      removeStyles("mobileXWaiting");
      return;
    }

    addStyles("mobileXHome", homeStyles);
    const { list, following } = homeFeeds(document.querySelector(homeTabs));
    if (selected(following)) {
      clearSwitch();
      removeStyles("mobileXWaiting");
      return;
    }
    // Don't expose another timeline while X hydrates or processes a tab click.
    // X can mount the feed before the header, or replace the header during navigation.
    // The signed-out landing page has no feed. Leave sign-in and dialogs usable.
    if (list || location.pathname.startsWith("/home") ||
      document.querySelector('[data-app-frame-nav], [data-testid="AppTabBar_Home_Link"], [data-testid="BottomBar"]')) {
      addStyles("mobileXWaiting", waitingStyles);
    } else {
      removeStyles("mobileXWaiting");
    }
    if (!following || following.matches(':disabled, [aria-disabled="true"]')) {
      clearSwitch();
      return;
    }
    if (pending !== following) {
      clearSwitch();
      pending = following;
    }
    if (timer !== undefined) return;
    following.click();
    if (selected(following)) {
      clearSwitch();
      removeStyles("mobileXWaiting");
    } else {
      // Safari can paint the tab before X attaches its listener. Recheck the
      // current route and tab each time, backing off if X is still loading.
      timer = setTimeout(() => {
        timer = undefined;
        sync();
      }, Math.min(800 * 2 ** attempts++, 12000));
    }
  }

  const update = throttle(sync, 60);
  const observer = new MutationObserver(update);
  observer.observe(document.body, {
    childList: true, subtree: true, attributes: true,
    attributeFilter: ["aria-selected", "aria-current", "data-state", "aria-disabled", "disabled", "data-pinned-timeline", "href", "role"],
  });
  window.addEventListener("popstate", sync);
  window.addEventListener("pageshow", sync);
  addStyles("mobileX", mobileStyles);
  changeTitleNotifications("off");
  sync();
  return () => {
    active = false;
    unlockVideo();
    observer.disconnect();
    clearSwitch();
    window.removeEventListener("popstate", sync);
    window.removeEventListener("pageshow", sync);
    changeTitleNotifications("on");
    for (const name of ["mobileX", "mobileXHome", "mobileXWaiting"]) removeStyles(name);
  };
}
