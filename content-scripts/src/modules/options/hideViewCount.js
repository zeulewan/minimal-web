import selectors from "../../selectors";
import addStyles, { removeStyles } from "../utilities/addStyles";

// CSS also covers recycled rows. Never change a grouped action's parent, which
// can contain every other action, or overwrite X's original display style.
export default function changeHideViewCounts(setting) {
  if (setting === "on") addStyles("viewCount", `${selectors.viewCount} { display: none !important; }`);
  if (setting === "off") removeStyles("viewCount");
}
