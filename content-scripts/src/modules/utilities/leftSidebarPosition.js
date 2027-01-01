import selectors from "../../selectors";
import addStyles from "./addStyles";

export function updateLeftSidebarPositioning() {
  // These offsets belong only to the classic layout. The new X frame reserves
  // its own rail width, even with no visible navigation links.
  if (/^\/(messages|search)(\/|$)/.test(window.location.pathname)) {
    addStyles(
      "navigation-position",
      `${selectors.leftSidebar} { flex: 0.5 1 auto; }
       @media only screen and (min-width: 1200px) {
         ${selectors.leftSidebar} { flex: 0.3 1 auto; }
       }
       body:has(${selectors.leftSidebarLinks}) main[role="main"] { align-items: flex-start; }`
    );
    return;
  }
  addStyles(
    "navigation-position",
    `@media only screen and (min-width: 1000px) {
       ${selectors.leftSidebar} {
         position: fixed;
         left: 0;
       }
     }
     @media only screen and (min-width: 1000px) and (max-width: 1265px) {
       body:has(${selectors.leftSidebarLinks}) { padding-left: 88px; }
     }`
  );
}
