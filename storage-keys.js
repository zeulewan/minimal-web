export const KeyExtensionStatus = "extensionStatus";
export const KeyListsButton = "listsButton";
export const KeyCommunitiesButton = "communitiesButton";
export const KeyTopicsButton = "topicsButton";
export const KeyXPremiumButton = "xPremiumButton";
export const KeyVerifiedOrgsButton = "verifiedOrgsButton";
export const KeyGrokButton = "grokButton";
export const KeyFollowingButton = "followingButton";
export const KeyFollowingTimeline = "followingTimeline";
export const KeyHideForYouTimeline = "hideForYouTimeline";
export const KeyHideCommunityTabs = "hideCommunityTabs";
export const KeyHidePinnedTabs = "hidePinnedTabs";
export const KeyTrendsHomeTimeline = "trendsHomeTimeline";
export const KeyRemoveTimelineTabs = "removeTimelineTabs";
export const KeyTimelineWidth = "timelineWidth";
export const KeyRemoveTimelineBorders = "timelineBorders";
export const KeyRemoveTweetBorders = "tweetBorders";
export const KeyStickyHeader = "stickyHeader";
export const KeySidebarLogo = "sidebarLogo";
export const KeyHomeButton = "homeButton";
export const KeyExploreButton = "exploreButton";
export const KeyNotificationsButton = "notificationsButton";
export const KeyMessagesButton = "messagesButton";
export const KeyCallsButton = "callsButton";
export const KeyMoneyButton = "moneyButton";
export const KeyHistoryButton = "historyButton";
export const KeyBookmarksButton = "bookmarksButton";
export const KeyMoreButton = "moreButton";
export const KeyCreatorStudioButton = "creatorStudioButton";
export const KeyJobsButton = "jobsButton";
export const KeyArticlesButton = "articles";
export const KeyProfileButton = "profileButton";
export const KeyNavigationButtonsLabels = "navigationButtonsLabels";
export const KeyNavigationCenter = "navigationCenter";
export const KeyUnreadCountBadge = "unreadCountBadge";
export const KeyReplyCount = "replyCount";
export const KeyRetweetCount = "retweetCount";
export const KeyLikeCount = "likeCount";
export const KeyFollowCount = "followCount";
export const KeyTweetButton = "tweetButton";
export const KeySearchBar = "searchBar";
export const KeyTransparentSearch = "transparentSearch";
export const KeyRemovePromotedPosts = "removePromotedPosts";
export const KeyRemoveTopicsToFollow = "removeTopicsToFollow";
export const KeyRecentMedia = "recentMedia";
export const KeyInterFont = "interFont";
export const KeyTitleNotifications = "titleNotifications";
export const KeyCustomCss = "customCss";
export const KeyHideViewCount = "hideViewCount";
export const KeyHideGrokDrawer = "hideGrokDrawer";
export const KeyHideMessagesDrawer = "hideMessagesDrawer";
export const KeyTweetButtonPosition = "tweetButtonPosition";

// Extension pages and the background use the same platform default. iPads
// can report a desktop Mac user agent when requesting desktop websites.
export function mobileProtection(nav) {
  return /Android|iPhone|iPad|iPod/i.test(nav?.userAgent ?? "") ||
    (nav?.platform === "MacIntel" && nav?.maxTouchPoints > 1);
}

export const defaultPreferences = {
  // Extension Status
  [KeyExtensionStatus]: "on",

  // Web protection
  builtInProtection: mobileProtection(globalThis.navigator) ? "on" : "off",
  blockAds: "on",
  blockTrackers: "on",
  autoUpdateFilters: "on",

  // Site controls
  xEnabled: "on",
  writerMode: "off",
  youtubeEnabled: "on",
  youtubeSubscriptions: "on",
  youtubeSubscriptionBar: "on",
  youtubeSidebar: "on",
  youtubeHeader: "on",
  youtubeSpeed: "default",
  youtubeSponsorBlock: "off",
  youtubeRecommendations: "on",
  youtubeShorts: "on",
  youtubeAdCards: "on",
  youtubeThumbnails: "hidden",
  youtubeTitles: "original",
  facebookEnabled: "on",
  facebookHome: "friends",
  facebookReels: "on",
  facebookStories: "on",
  facebookSponsored: "on",
  facebookSuggestions: "on",

  // Timeline Features
  [KeyTimelineWidth]: 700,
  [KeyRemoveTimelineBorders]: "off",
  [KeyRemoveTweetBorders]: "off",
  [KeyStickyHeader]: "on",
  [KeyFollowingTimeline]: "on",
  [KeyHideForYouTimeline]: "on",
  [KeyHideCommunityTabs]: "off",
  [KeyHidePinnedTabs]: "off",
  [KeyHideViewCount]: "off",
  [KeyRecentMedia]: "off",
  [KeyTrendsHomeTimeline]: "off",
  [KeyRemovePromotedPosts]: "on",
  [KeyRemoveTopicsToFollow]: "on",
  [KeyRemoveTimelineTabs]: "off",
  [KeyFollowCount]: "on",
  [KeyReplyCount]: "on",
  [KeyRetweetCount]: "on",
  [KeyLikeCount]: "on",

  // Navigation Features
  [KeySidebarLogo]: "off",
  [KeyNavigationButtonsLabels]: "never",
  [KeyNavigationCenter]: "off",
  [KeyUnreadCountBadge]: "off",
  [KeyHideGrokDrawer]: "on",
  [KeyHideMessagesDrawer]: "on",

  // Interface Features
  [KeyInterFont]: "off",
  [KeySearchBar]: "on",
  [KeyTransparentSearch]: "off",
  [KeyTitleNotifications]: "on",
  [KeyTweetButton]: "on",
  [KeyTweetButtonPosition]: "floating",

  // Sidebar Features
  [KeyHomeButton]: "on",
  [KeyExploreButton]: "on",
  [KeyNotificationsButton]: "on",
  [KeyMessagesButton]: "on",
  [KeyCallsButton]: "off",
  [KeyMoneyButton]: "off",
  [KeyHistoryButton]: "off",
  [KeyGrokButton]: "on",
  [KeyFollowingButton]: "on",
  [KeyCreatorStudioButton]: "on",
  [KeyXPremiumButton]: "off",
  [KeyListsButton]: "on",
  [KeyBookmarksButton]: "on",
  [KeyMoreButton]: "on",
  [KeyJobsButton]: "off",
  [KeyCommunitiesButton]: "on",
  [KeyArticlesButton]: "off",
  [KeyTopicsButton]: "off",
  [KeyVerifiedOrgsButton]: "off",
  [KeyProfileButton]: "on",

  // Advanced Features
  [KeyCustomCss]: "",
};

export const allSettingsKeys = Object.keys(defaultPreferences);
