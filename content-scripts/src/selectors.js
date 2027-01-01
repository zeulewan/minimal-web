import navigationSelectors from "./navigationSelectors.js";
import feedSelectors from "./feedSelectors.js";

const selectors = { ...navigationSelectors, ...feedSelectors };

// Layout
selectors.mainWrapper = `main[role="main"]`;
selectors.mainColumn = `[data-testid="primaryColumn"]`;
selectors.topHeader = `${selectors.mainColumn} > div > div:nth-of-type(1)`;
selectors.leftSidebar = `header[role="banner"]`;
selectors.leftSidebarLinks = `${selectors.leftSidebar} nav[role="navigation"]`;
selectors.leftSidebarUnreadBadge = `${selectors.leftSidebarLinks} a svg + div[aria-label]:only-of-type`;
selectors.accountSwitcherButton = `[data-testid="SideNav_AccountSwitcher_Button"]`;
selectors.rightSidebar = `[data-testid="sidebarColumn"]`;
// Drawer selectors
selectors.grokDrawer = `[data-testid="GrokDrawer"]`;
selectors.grokDrawerHeader = `div[data-testid="GrokDrawerHeader"]`;
selectors.messagesDrawer = `[data-testid="chat-drawer-root"]`;
selectors.messagesDrawerMain = `[data-testid="chat-drawer-main"]`;
selectors.messagesDrawerLegacy = `[data-testid="DMDrawer"]`;
selectors.grokSvg = 'svg:has(path[d="M12.745 20.54l10.97-8.19c.539-.4 1.307-.244 1.564.38 1.349 3.288.746 7.241-1.938 9.955-2.683 2.714-6.417 3.31-9.83 1.954l-3.728 1.745c5.347 3.697 11.84 2.782 15.898-1.324 3.219-3.255 4.216-7.692 3.284-11.693l.008.009c-1.351-5.878.332-8.227 3.782-13.031L33 0l-4.54 4.59v-.014L12.743 20.544m-2.263 1.987c-3.837-3.707-3.175-9.446.1-12.755 2.42-2.449 6.388-3.448 9.852-1.979l3.72-1.737c-.67-.49-1.53-1.017-2.515-1.387-4.455-1.854-9.789-.931-13.41 2.728-3.483 3.523-4.579 8.94-2.697 13.561 1.405 3.454-.899 5.898-3.22 8.364C1.49 30.2.666 31.074 0 32l10.478-9.466"])';

// Current X sidebar and floating controls
selectors.currentAside = "[data-app-frame] main + aside";
selectors.currentSearch = selectors.currentAside + ' form[role="search"]';
selectors.currentPost = '[data-app-frame-nav] a[href="/compose/post"]';
selectors.dockWindow = '[data-slot="xds-dock-window"]';
selectors.grokLauncher = '[data-slot="xds-dock-launcher"][aria-label*="Grok"]';
selectors.chatLauncher = '[data-slot="xds-dock-launcher"][aria-label^="Chat"]';

// Search
selectors.searchBox = `${selectors.rightSidebar} form[role="search"]`;
selectors.searchBoxInput = `${selectors.searchBox} input:only-child`;
selectors.searchListBox = `${selectors.searchBox} div[role="listbox"]`;
selectors.tweetButton = `[data-testid="SideNav_NewTweet_Button"]`;

export default selectors;
