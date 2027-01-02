// The new rail has no AppTabBar_* test IDs. Use routes inside the primary
// navigation so hiding an item never hides the same link in a post or menu.
const currentRail = "[data-app-frame-nav]";
const currentNav = `${currentRail} nav`;
const currentAccount = `${currentRail} :is(.mt-auto > button, button[aria-label="Account menu"])`;
const classicNav = 'header[role="banner"] nav[role="navigation"]';
const link = (routes, ...fallbacks) => {
  const targets = routes.flatMap(route => [`a[href="${route}"]`, `a[href^="${route}?"]`, `a[href="${route}/"]`]);
  return `:is(${currentNav}, ${classicNav}) > :is(${[...targets, ...fallbacks].join(", ")})`;
};
const accountRoute = name => [`a[href$="/${name}"]`, `a[href*="/${name}?"]`, `a[href$="/${name}/"]`];

const sidebarLinks = {
  logo: `${currentRail} a[aria-label="X"][href="/home"], header[role="banner"] h1[role="heading"]`,
  home: link(["/home"], '[data-testid="AppTabBar_Home_Link"]'),
  explore: link(["/explore"], '[data-testid="AppTabBar_Explore_Link"]'),
  notifications: link(["/notifications"], '[data-testid="AppTabBar_Notifications_Link"]'),
  messages: link(["/i/chat", "/messages"], '[data-testid="AppTabBar_DirectMessage_Link"]'),
  following: link(["/i/connect_people"], '[data-testid*="Following"]', ...accountRoute("following"), 'a[aria-label="Follow"]', 'a[aria-label="Following"]'),
  calls: link(["/i/calls"]),
  money: link(["/i/money"]),
  history: link(["/i/history"]),
  bookmarks: link(["/i/bookmarks"], '[data-testid="AppTabBar_Bookmarks_Link"]'),
  more: link([], '[data-testid="AppTabBar_More_Menu"]', '[role="button"][aria-label="More"]', '[aria-label="More menu items"]', 'button[data-slot="xds-menu-trigger"]'),
  creatorStudio: link(["/i/jf/creators/studio", "/i/creator-studio"], '[data-testid*="Creator"]'),
  jobs: link(["/jobs", "/i/jobs"], '[data-testid*="Jobs"]'),
  articles: link(["/compose/articles", "/i/articles"], '[data-testid*="Articles"]'),
  topics: link([], ...accountRoute("topics")),
  communities: link([], ...accountRoute("communities"), '[data-testid="AppTabBar_Communities_Link"]',
    '[aria-label="Communities" i]', '[aria-label="Your Communities" i]', ':has([data-label="Your Communities" i])'),
  profile: link([], '[data-testid="AppTabBar_Profile_Link"]', 'a[aria-label="Profile"]', 'a:has(svg[data-icon="icon-person"], svg[data-icon="icon-person-fill"])'),
  lists: link([], '[data-testid="AppTabBar_Lists_Link"]', ...accountRoute("lists")),
  xPremium: link(["/i/premium", "/i/premium_sign_up", "/settings/premium"], '[data-testid*="Premium"]'),
  verifiedOrgs: link(["/i/verified-orgs", "/i/verified-choose", "/i/verified-orgs-signup"], '[data-testid*="Verified"]'),
  grok: link(["/i/grok"], '[data-testid*="Grok"]'),
};

export default {
  sidebarLinks,
  currentRail,
  currentNav,
  currentAccount,
  currentNavLabel: `${currentNav} span[aria-hidden="true"]:has(> span[data-label])`,
  currentUnreadBadge: `${currentNav} > * span[aria-hidden="true"] > span.absolute:has(> span[aria-label])`,
};
