import {
  KeyArticlesButton,
  KeyBookmarksButton,
  KeyCallsButton,
  KeyCommunitiesButton,
  KeyCreatorStudioButton,
  KeyExploreButton,
  KeyFollowingButton,
  KeyGrokButton,
  KeyHistoryButton,
  KeyHomeButton,
  KeyJobsButton,
  KeyListsButton,
  KeyMessagesButton,
  KeyMoneyButton,
  KeyMoreButton,
  KeyNotificationsButton,
  KeyProfileButton,
  KeyTopicsButton,
  KeyVerifiedOrgsButton,
  KeyXPremiumButton,
} from "../../../../storage-keys";
import { changeSidebarSetting } from "../options/navigation";
import { syncSidebarShortcuts } from "../utilities/sidebar";

const sidebarSettings = {
  home: KeyHomeButton,
  explore: KeyExploreButton,
  notifications: KeyNotificationsButton,
  messages: KeyMessagesButton,
  following: KeyFollowingButton,
  calls: KeyCallsButton,
  money: KeyMoneyButton,
  history: KeyHistoryButton,
  bookmarks: KeyBookmarksButton,
  more: KeyMoreButton,
  creatorStudio: KeyCreatorStudioButton,
  jobs: KeyJobsButton,
  articles: KeyArticlesButton,
  communities: KeyCommunitiesButton,
  topics: KeyTopicsButton,
  lists: KeyListsButton,
  profile: KeyProfileButton,
  xPremium: KeyXPremiumButton,
  grok: KeyGrokButton,
  verifiedOrgs: KeyVerifiedOrgsButton,
};

export const syncSidebarFeatures = data => syncSidebarShortcuts(data, sidebarSettings);

export const applySidebarFeatures = data => {
  for (const [name, key] of Object.entries(sidebarSettings)) {
    changeSidebarSetting(name, data[key]);
  }
  syncSidebarFeatures(data);
};
