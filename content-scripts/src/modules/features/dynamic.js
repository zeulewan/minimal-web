import {
  KeyRecentMedia, KeyFollowingTimeline,
  KeyHideGrokDrawer, KeyRemoveTimelineTabs, KeyTrendsHomeTimeline,
} from "../../../../storage-keys";
import { syncSidebarFeatures } from "./sidebar";
import {
  changeFollowingTimeline, changeHomeTabVisibility, changeRecentMedia, changeTimelineTabs,
  changeTrendsHomeTimeline, changeWriterMode, enableGrokDrawerOnGrokButtonClick,
} from "../options/timeline";
import hideRightSidebar from "../utilities/hideRightSidebar";
import { updateLeftSidebarPositioning } from "../utilities/leftSidebarPosition";
import { addSmallerSearchBarStyle, stopSearchHandlers } from "../utilities/other-styles";

// Only route-sensitive styles and controls that require actual DOM nodes
// need to run again while X replaces the contents of the page.
export function runDynamicFeatures(data, { syncLinks = true } = {}) {
  changeTimelineTabs(data[KeyRemoveTimelineTabs]);
  changeWriterMode(data.writerMode);
  changeFollowingTimeline(data[KeyFollowingTimeline]);
  changeHomeTabVisibility(data);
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
  changeHomeTabVisibility();
  changeRecentMedia("off");
  document.querySelectorAll(".mt-sidebar-button[data-mt-shortcut]").forEach(node => node.remove());
}
