import {
  KeyRecentMedia, KeyFollowingTimeline, KeyHideForYouTimeline,
  KeyHideGrokDrawer, KeyRemoveTimelineTabs, KeyTrendsHomeTimeline,
} from "../../../../storage-keys";
import { syncSidebarFeatures } from "./sidebar";
import {
  changeFollowingTimeline, changeHideForYouTimeline, changeRecentMedia, changeTimelineTabs,
  changeTrendsHomeTimeline, enableGrokDrawerOnGrokButtonClick,
} from "../options/timeline";
import hideRightSidebar from "../utilities/hideRightSidebar";
import { updateLeftSidebarPositioning } from "../utilities/leftSidebarPosition";
import { addSmallerSearchBarStyle, stopSearchHandlers } from "../utilities/other-styles";

// Only route-sensitive styles and controls that require actual DOM nodes
// need to run again while X replaces the contents of the page.
export function runDynamicFeatures(data, { syncLinks = true } = {}) {
  changeTimelineTabs(data[KeyRemoveTimelineTabs]);
  changeFollowingTimeline(data[KeyFollowingTimeline]);
  changeHideForYouTimeline(data[KeyHideForYouTimeline]);
  changeRecentMedia(data[KeyRecentMedia]);
  changeTrendsHomeTimeline(data[KeyTrendsHomeTimeline]);
  hideRightSidebar(data);
  addSmallerSearchBarStyle();
  updateLeftSidebarPositioning();
  if (syncLinks) syncSidebarFeatures(data);
  enableGrokDrawerOnGrokButtonClick(data[KeyHideGrokDrawer]);
}

export function stopDynamicFeatures() {
  stopSearchHandlers();
  enableGrokDrawerOnGrokButtonClick("off");
  changeFollowingTimeline("off");
  changeHideForYouTimeline("off");
  changeRecentMedia("off");
  document.querySelectorAll(".mt-sidebar-button[data-mt-shortcut]").forEach(node => node.remove());
}
