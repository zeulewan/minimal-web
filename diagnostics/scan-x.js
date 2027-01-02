/* Minimal Web: read-only selector scan. Paste in X's developer console.
No requests, storage access, clicks, or post/account text collection.
A missing match means "not present on this page", not "obsolete".
*/
(() => {
  const selectors = [
  [
    "sidebarLinks.logo",
    "[data-app-frame-nav] a[aria-label=\"X\"][href=\"/home\"], header[role=\"banner\"] h1[role=\"heading\"]"
  ],
  [
    "sidebarLinks.home",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/home\"], a[href^=\"/home?\"], a[href=\"/home/\"], [data-testid=\"AppTabBar_Home_Link\"])"
  ],
  [
    "sidebarLinks.explore",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/explore\"], a[href^=\"/explore?\"], a[href=\"/explore/\"], [data-testid=\"AppTabBar_Explore_Link\"])"
  ],
  [
    "sidebarLinks.notifications",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/notifications\"], a[href^=\"/notifications?\"], a[href=\"/notifications/\"], [data-testid=\"AppTabBar_Notifications_Link\"])"
  ],
  [
    "sidebarLinks.messages",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/i/chat\"], a[href^=\"/i/chat?\"], a[href=\"/i/chat/\"], a[href=\"/messages\"], a[href^=\"/messages?\"], a[href=\"/messages/\"], [data-testid=\"AppTabBar_DirectMessage_Link\"])"
  ],
  [
    "sidebarLinks.following",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/i/connect_people\"], a[href^=\"/i/connect_people?\"], a[href=\"/i/connect_people/\"], [data-testid*=\"Following\"], a[href$=\"/following\"], a[href*=\"/following?\"], a[href$=\"/following/\"], a[aria-label=\"Follow\"], a[aria-label=\"Following\"])"
  ],
  [
    "sidebarLinks.calls",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/i/calls\"], a[href^=\"/i/calls?\"], a[href=\"/i/calls/\"])"
  ],
  [
    "sidebarLinks.money",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/i/money\"], a[href^=\"/i/money?\"], a[href=\"/i/money/\"])"
  ],
  [
    "sidebarLinks.history",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/i/history\"], a[href^=\"/i/history?\"], a[href=\"/i/history/\"])"
  ],
  [
    "sidebarLinks.bookmarks",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/i/bookmarks\"], a[href^=\"/i/bookmarks?\"], a[href=\"/i/bookmarks/\"], [data-testid=\"AppTabBar_Bookmarks_Link\"])"
  ],
  [
    "sidebarLinks.more",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is([data-testid=\"AppTabBar_More_Menu\"], [role=\"button\"][aria-label=\"More\"], [aria-label=\"More menu items\"], button[data-slot=\"xds-menu-trigger\"])"
  ],
  [
    "sidebarLinks.creatorStudio",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/i/jf/creators/studio\"], a[href^=\"/i/jf/creators/studio?\"], a[href=\"/i/jf/creators/studio/\"], a[href=\"/i/creator-studio\"], a[href^=\"/i/creator-studio?\"], a[href=\"/i/creator-studio/\"], [data-testid*=\"Creator\"])"
  ],
  [
    "sidebarLinks.jobs",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/jobs\"], a[href^=\"/jobs?\"], a[href=\"/jobs/\"], a[href=\"/i/jobs\"], a[href^=\"/i/jobs?\"], a[href=\"/i/jobs/\"], [data-testid*=\"Jobs\"])"
  ],
  [
    "sidebarLinks.articles",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/compose/articles\"], a[href^=\"/compose/articles?\"], a[href=\"/compose/articles/\"], a[href=\"/i/articles\"], a[href^=\"/i/articles?\"], a[href=\"/i/articles/\"], [data-testid*=\"Articles\"])"
  ],
  [
    "sidebarLinks.topics",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href$=\"/topics\"], a[href*=\"/topics?\"], a[href$=\"/topics/\"])"
  ],
  [
    "sidebarLinks.communities",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href$=\"/communities\"], a[href*=\"/communities?\"], a[href$=\"/communities/\"], [data-testid=\"AppTabBar_Communities_Link\"], [aria-label=\"Communities\" i], [aria-label=\"Your Communities\" i], :has([data-label=\"Your Communities\" i]))"
  ],
  [
    "sidebarLinks.profile",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is([data-testid=\"AppTabBar_Profile_Link\"], a[aria-label=\"Profile\"], a:has(svg[data-icon=\"icon-person\"], svg[data-icon=\"icon-person-fill\"]))"
  ],
  [
    "sidebarLinks.lists",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is([data-testid=\"AppTabBar_Lists_Link\"], a[href$=\"/lists\"], a[href*=\"/lists?\"], a[href$=\"/lists/\"])"
  ],
  [
    "sidebarLinks.xPremium",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/i/premium\"], a[href^=\"/i/premium?\"], a[href=\"/i/premium/\"], a[href=\"/i/premium_sign_up\"], a[href^=\"/i/premium_sign_up?\"], a[href=\"/i/premium_sign_up/\"], a[href=\"/settings/premium\"], a[href^=\"/settings/premium?\"], a[href=\"/settings/premium/\"], [data-testid*=\"Premium\"])"
  ],
  [
    "sidebarLinks.verifiedOrgs",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/i/verified-orgs\"], a[href^=\"/i/verified-orgs?\"], a[href=\"/i/verified-orgs/\"], a[href=\"/i/verified-choose\"], a[href^=\"/i/verified-choose?\"], a[href=\"/i/verified-choose/\"], a[href=\"/i/verified-orgs-signup\"], a[href^=\"/i/verified-orgs-signup?\"], a[href=\"/i/verified-orgs-signup/\"], [data-testid*=\"Verified\"])"
  ],
  [
    "sidebarLinks.grok",
    ":is([data-app-frame-nav] nav, header[role=\"banner\"] nav[role=\"navigation\"]) > :is(a[href=\"/i/grok\"], a[href^=\"/i/grok?\"], a[href=\"/i/grok/\"], [data-testid*=\"Grok\"])"
  ],
  [
    "currentRail",
    "[data-app-frame-nav]"
  ],
  [
    "currentNav",
    "[data-app-frame-nav] nav"
  ],
  [
    "currentAccount",
    "[data-app-frame-nav] :is(.mt-auto > button, button[aria-label=\"Account menu\"])"
  ],
  [
    "currentNavLabel",
    "[data-app-frame-nav] nav span[aria-hidden=\"true\"]:has(> span[data-label])"
  ],
  [
    "currentUnreadBadge",
    "[data-app-frame-nav] nav > * span[aria-hidden=\"true\"] > span.absolute:has(> span[aria-label])"
  ],
  [
    "modernColumn",
    "main[class*=\"--x-main-column-width\"]"
  ],
  [
    "feedColumn",
    "main[class*=\"--x-main-column-width\"], [data-testid=\"primaryColumn\"]"
  ],
  [
    "homeTimelineTablist",
    "main header[data-page-header] [role=\"tablist\"]:has(button[data-pinned-timeline]), [data-testid=\"primaryColumn\"] [data-testid=\"ScrollSnap-List\"][role=\"tablist\"]"
  ],
  [
    "timelineTabs",
    "main header[data-page-header] [role=\"tablist\"]:has(button[data-pinned-timeline]), [data-testid=\"primaryColumn\"] > div:first-child > div:first-child > div:first-child > div:only-child > nav:only-child, [data-testid=\"primaryColumn\"] [data-testid=\"ScrollSnap-List\"][role=\"tablist\"]"
  ],
  [
    "pinnedFollowing",
    "button[data-pinned-timeline=\"following\"]"
  ],
  [
    "pinnedForYou",
    "button[data-pinned-timeline=\"for-you\"]"
  ],
  [
    "pinnedList",
    "[data-pinned-timeline^=\"list\" i], a[href^=\"/i/lists/\"]"
  ],
  [
    "pinnedCommunity",
    "[data-pinned-timeline^=\"community\" i], [data-pinned-timeline^=\"communities\" i], [data-community-id], a[href^=\"/i/communities/\"], a[href$=\"/communities\"], a[href*=\"/communities?\"], [aria-label=\"Your Communities\" i]"
  ],
  [
    "feedHeader",
    "main header[data-page-header]"
  ],
  [
    "feedItem",
    "main li[data-index] > [role=\"article\"][data-href*=\"/status/\"]"
  ],
  [
    "homeEditor",
    "main :is([contenteditable=\"true\"][role=\"textbox\"], [data-testid^=\"tweetTextarea_\"]):focus:not(header *, article *, [role=\"article\"] *, [role=\"dialog\"] *, [role=\"search\"] *)"
  ],
  [
    "promotedPost",
    "[data-testid=\"placementTracking\"] article, main [data-testid=\"promotedTweet\"], main [data-promoted=\"true\"][role=\"article\"], main a[href*=\"quick_promote_web\"]"
  ],
  [
    "topicSuggestions",
    "[data-testid=\"primaryColumn\"] section[aria-labelledby^=\"accessible-list-\"] > div[aria-label*=\"topic\" i][aria-label$=\"Carousel\" i], main a[href*=\"/i/flow/topics_selector\"], main a[href*=\"/i/topics/picker/home\"], main [data-testid=\"topicsToFollow\"]"
  ],
  [
    "viewCount",
    "[role=\"group\"] a[href*=\"/status/\"][href$=\"/analytics\"], [role=\"group\"] a[href*=\"/status/\"][href*=\"/analytics?\"], [role=\"group\"] [data-engagement-action=\"analytics\"], [role=\"group\"] [data-engagement-action=\"views\"]"
  ],
  [
    "replyCount",
    "[role=\"group\"] [data-engagement-action=\"reply\"] .x-animated-count-visual"
  ],
  [
    "retweetCount",
    "[role=\"group\"] [data-engagement-action=\"retweet\"] .x-animated-count-visual"
  ],
  [
    "likeCount",
    "[role=\"group\"] [data-engagement-action=\"like\"] .x-animated-count-visual"
  ],
  [
    "grokAction",
    "button[aria-label=\"Explain this post\"], button[aria-label=\"Grok actions\"]"
  ],
  [
    "grokIcon",
    "svg[data-icon=\"icon-logo-grok\"]"
  ],
  [
    "mainWrapper",
    "main[role=\"main\"]"
  ],
  [
    "mainColumn",
    "[data-testid=\"primaryColumn\"]"
  ],
  [
    "topHeader",
    "[data-testid=\"primaryColumn\"] > div > div:nth-of-type(1)"
  ],
  [
    "leftSidebar",
    "header[role=\"banner\"]"
  ],
  [
    "leftSidebarLinks",
    "header[role=\"banner\"] nav[role=\"navigation\"]"
  ],
  [
    "leftSidebarUnreadBadge",
    "header[role=\"banner\"] nav[role=\"navigation\"] a svg + div[aria-label]:only-of-type"
  ],
  [
    "accountSwitcherButton",
    "[data-testid=\"SideNav_AccountSwitcher_Button\"]"
  ],
  [
    "rightSidebar",
    "[data-testid=\"sidebarColumn\"]"
  ],
  [
    "grokDrawer",
    "[data-testid=\"GrokDrawer\"]"
  ],
  [
    "grokDrawerHeader",
    "div[data-testid=\"GrokDrawerHeader\"]"
  ],
  [
    "messagesDrawer",
    "[data-testid=\"chat-drawer-root\"]"
  ],
  [
    "messagesDrawerMain",
    "[data-testid=\"chat-drawer-main\"]"
  ],
  [
    "messagesDrawerLegacy",
    "[data-testid=\"DMDrawer\"]"
  ],
  [
    "grokSvg",
    "svg:has(path[d=\"M12.745 20.54l10.97-8.19c.539-.4 1.307-.244 1.564.38 1.349 3.288.746 7.241-1.938 9.955-2.683 2.714-6.417 3.31-9.83 1.954l-3.728 1.745c5.347 3.697 11.84 2.782 15.898-1.324 3.219-3.255 4.216-7.692 3.284-11.693l.008.009c-1.351-5.878.332-8.227 3.782-13.031L33 0l-4.54 4.59v-.014L12.743 20.544m-2.263 1.987c-3.837-3.707-3.175-9.446.1-12.755 2.42-2.449 6.388-3.448 9.852-1.979l3.72-1.737c-.67-.49-1.53-1.017-2.515-1.387-4.455-1.854-9.789-.931-13.41 2.728-3.483 3.523-4.579 8.94-2.697 13.561 1.405 3.454-.899 5.898-3.22 8.364C1.49 30.2.666 31.074 0 32l10.478-9.466\"])"
  ],
  [
    "currentAside",
    "[data-app-frame] main + aside"
  ],
  [
    "currentSearch",
    "[data-app-frame] main + aside form[role=\"search\"]"
  ],
  [
    "currentPost",
    "[data-app-frame-nav] a[href=\"/compose/post\"]"
  ],
  [
    "dockWindow",
    "[data-slot=\"xds-dock-window\"]"
  ],
  [
    "grokLauncher",
    "[data-slot=\"xds-dock-launcher\"][aria-label*=\"Grok\"]"
  ],
  [
    "chatLauncher",
    "[data-slot=\"xds-dock-launcher\"][aria-label^=\"Chat\"]"
  ],
  [
    "searchBox",
    "[data-testid=\"sidebarColumn\"] form[role=\"search\"]"
  ],
  [
    "searchBoxInput",
    "[data-testid=\"sidebarColumn\"] form[role=\"search\"] input:only-child"
  ],
  [
    "searchListBox",
    "[data-testid=\"sidebarColumn\"] form[role=\"search\"] div[role=\"listbox\"]"
  ],
  [
    "tweetButton",
    "[data-testid=\"SideNav_NewTweet_Button\"]"
  ]
];
  const results = selectors.map(([name, selector]) => {
    try {
      const nodes = [...document.querySelectorAll(selector)];
      const visible = nodes.filter(node => {
        const style = getComputedStyle(node);
        return node.getClientRects().length && style.visibility !== "hidden" && style.display !== "none";
      }).length;
      return { name, matches: nodes.length, visible, result: nodes.length ? "matched" : "not present on this page" };
    } catch (error) {
      return { name, result: "invalid selector", error: error.message };
    }
  });
  const found = name => results.some(item => item.name === name && item.matches);
  const layout = found("modernColumn") || found("currentRail") ? "current" : found("mainColumn") ? "classic" : "unrecognized";
  console.info("X layout", layout, "Matching selectors", results.filter(row => row.matches).length, "of", results.length);
  console.table(results);
  return results;
})();
