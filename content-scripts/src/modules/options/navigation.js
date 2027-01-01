import selectors from "../../selectors";
import addStyles, { removeStyles } from "../utilities/addStyles";

const changeVisibility = (name, selector, state) => {
  if (state === "off") addStyles(name, `${selector} { display: none !important; }`);
  if (state === "on") removeStyles(name);
};

export const changeSidebarSetting = (name, state) => changeVisibility(name, selectors.sidebarLinks[name], state);
export const changeSidebarLogo = state => changeSidebarSetting("logo", state);

export const changeUnreadCountBadge = state => changeVisibility(
  "unreadCountBadge",
  `${selectors.leftSidebarUnreadBadge},
   ${selectors.accountSwitcherButton} > div > svg + div[aria-label],
   ${selectors.currentUnreadBadge}`,
  state
);

export const changeNavigationButtonsLabels = (setting) => {
  if (setting === "always") {
    removeStyles("navigationLabels");
    return;
  }
  if (setting !== "never" && setting !== "hover") return;

  // Let X expand its own rail when there is room. A forced expansion at
  // phone/tablet widths would cover the feed and the compose control.
  const inactive = setting === "hover" ? ":not(:hover):not(:focus-within)" : "";
  addStyles(
    "navigationLabels",
    `${selectors.currentRail}${inactive} {
       --x-sidebar-expanded: 0 !important;
     }
     ${selectors.leftSidebarLinks}${inactive} > * > div > div + div:last-child,
     ${selectors.accountSwitcherButton}${inactive} > div:not(:first-child) {
       ${setting === "hover" ? "opacity: 0;" : "display: none !important;"}
     }`
  );
};

export const changeNavigationCenter = state => {
  if (state === "on") {
    addStyles(
      "navigationCenter",
      `${selectors.leftSidebar} > div > div > div {
         justify-content: center;
         padding-top: 0;
       }
       ${selectors.currentRail} [data-rail-overflow] {
         justify-content: safe center !important;
         flex-grow: 1;
       }`
    );
  }
  if (state === "off") removeStyles("navigationCenter");
};

export const hideGrokDrawer = state => {
  // A Grok action from a post explicitly opens the otherwise hidden drawer.
  if (state === "on") addStyles("grokDrawer", `${selectors.grokDrawer}:not(.mt-grok-drawer-enabled) { display: none !important; }`);
  if (state === "off") removeStyles("grokDrawer");
};

export const hideMessagesDrawer = state => {
  if (state === "on") {
    addStyles("messagesDrawer", `${selectors.messagesDrawer}, ${selectors.messagesDrawerLegacy} { display: none !important; }`);
  }
  if (state === "off") {
    removeStyles("messagesDrawer");
    removeStyles("messagesDrawerVisibility");
  }
};
