import { KeyRecentMedia, KeySearchBar, KeyTrendsHomeTimeline } from "../../../../storage-keys";
import selectors from "../../selectors";
import { isHomePage } from "./routes";
import addStyles from "./addStyles";

const aside = selectors.currentAside;
const panels = `${aside} > div > div.sticky`;

export default function hideRightSidebar(settings) {
  // Don't detach React-owned sections. Search filters must remain usable,
  // including after navigating back to Search without a page load.
  const search = /^\/(search|explore)(\/|$)/.test(window.location.pathname);
  if (search) {
    addStyles("hide-sidebar", `
      ${selectors.rightSidebar} aside[role="complementary"],
      ${selectors.rightSidebar} section[role="region"]:has([data-testid="trend"]),
      ${panels} > section:has(a[href^="/search?"], a[href^="/i/trending/"], a[href^="/i/connect_people"]) {
        display: none !important;
      }
    `);
    return;
  }

  const keep = [];
  if (settings[KeySearchBar] === "on") keep.push('form[role="search"]');
  if (settings[KeyTrendsHomeTimeline] === "on" && isHomePage()) {
    keep.push('a[href^="/search?"]', 'a[href^="/i/trending/"]', '[data-testid="trend"]');
  }
  if (settings[KeyRecentMedia] === "on" && /^\/\w+\/?$/.test(window.location.pathname) && !isHomePage()) {
    keep.push('a[href*="/photo/"]', 'a[href$="/media"]', '[data-testid="tweetPhoto"]');
  }
  // X sometimes renders a form or media link without the usual wrapper.
  const targets = keep.join(", ");
  const modern = keep.length
    ? `${panels} > :not(${targets}):not(:has(${targets})) { display: none !important; }`
    : `${aside} { display: none !important; }
       @media (min-width: 1024px) {
         [data-app-frame] > div > div:has(> main + aside) {
           grid-template-columns: minmax(0, var(--x-main-column-width)) !important;
           justify-content: center;
         }
       }`;
  addStyles("hide-sidebar", `
    ${selectors.rightSidebar} {
      visibility: hidden;
      width: 0;
      margin: 0;
      padding: 0;
      z-index: 1;
    }
    ${modern}
  `);
}
