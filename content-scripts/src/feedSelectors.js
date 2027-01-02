// Current X uses a semantic main and pinned feed IDs. Older clients expose test IDs.
const modernColumn = 'main[class*="--x-main-column-width"]';
const legacyColumn = '[data-testid="primaryColumn"]';
const modernTabs = 'main header[data-page-header] [role="tablist"]:has(button[data-pinned-timeline])';
const legacyTabs = legacyColumn + ' [data-testid="ScrollSnap-List"][role="tablist"]';

export default {
  modernColumn,
  feedColumn: modernColumn + ', ' + legacyColumn,
  homeTimelineTablist: modernTabs + ', ' + legacyTabs,
  timelineTabs: [
    modernTabs,
    legacyColumn + ' > div:first-child > div:first-child > div:first-child > div:only-child > nav:only-child',
    legacyTabs,
  ].join(', '),
  pinnedFollowing: 'button[data-pinned-timeline="following"]',
  pinnedForYou: 'button[data-pinned-timeline="for-you"]',
  pinnedList: '[data-pinned-timeline^="list" i], a[href^="/i/lists/"]',
  pinnedCommunity: [
    '[data-pinned-timeline^="community" i]', '[data-pinned-timeline^="communities" i]',
    '[data-community-id]', 'a[href^="/i/communities/"]', 'a[href$="/communities"]', 'a[href*="/communities?"]',
    '[aria-label="Your Communities" i]',
  ].join(', '),
  feedHeader: 'main header[data-page-header]',
  feedItem: 'main li[data-index] > [role="article"][data-href*="/status/"]',
  homeEditor: 'main :is([contenteditable="true"][role="textbox"], [data-testid^="tweetTextarea_"]):focus:not(header *, article *, [role="article"] *, [role="dialog"] *, [role="search"] *)',
  promotedPost: [
    '[data-testid="placementTracking"] article',
    'main [data-testid="promotedTweet"]',
    'main [data-promoted="true"][role="article"]',
    'main a[href*="quick_promote_web"]',
  ].join(', '),
  topicSuggestions: [
    legacyColumn + ' section[aria-labelledby^="accessible-list-"] > div[aria-label*="topic" i][aria-label$="Carousel" i]',
    'main a[href*="/i/flow/topics_selector"]',
    'main a[href*="/i/topics/picker/home"]',
    'main [data-testid="topicsToFollow"]',
  ].join(', '),
  viewCount: [
    '[role="group"] a[href*="/status/"][href$="/analytics"]',
    '[role="group"] a[href*="/status/"][href*="/analytics?"]',
    '[role="group"] [data-engagement-action="analytics"]',
    '[role="group"] [data-engagement-action="views"]',
  ].join(', '),
  replyCount: '[role="group"] [data-engagement-action="reply"] .x-animated-count-visual',
  retweetCount: '[role="group"] [data-engagement-action="retweet"] .x-animated-count-visual',
  likeCount: '[role="group"] [data-engagement-action="like"] .x-animated-count-visual',
  grokAction: 'button[aria-label="Explain this post"], button[aria-label="Grok actions"]',
  grokIcon: 'svg[data-icon="icon-logo-grok"]',
};
