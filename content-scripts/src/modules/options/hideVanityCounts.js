import selectors from "../../selectors";
import addStyles, { removeStyles } from "../utilities/addStyles";

// Legacy preferences use both hide/show and off/on. Only conceal the number,
// leaving the current X action icons and their accessible labels intact.
const countSetting = (key, targets) => (value) => {
  if (value === "hide" || value === "off") {
    addStyles(key, `${targets} { visibility: hidden !important; }`);
  } else if (value === "show" || value === "on") {
    removeStyles(key);
  }
};

export const changeReplyCount = countSetting("replyCount", `
  ${selectors.replyCount}, [data-testid="reply"] span`);

export const changeRetweetCount = countSetting("retweetCount", `
  ${selectors.retweetCount}, [href$="/retweets"], [href$="/retweets/with_comments"],
  [data-testid="retweet"] span, [data-testid="unretweet"] span`);

export const changeLikeCount = countSetting("likeCount", `
  ${selectors.likeCount}, [href$="/likes"][href*="/status/"],
  [data-testid="like"] span, [data-testid="unlike"] span`);

export const changeFollowingAndFollowersCounts = countSetting("followCount", `
  main a[href$="/followers"] > span:first-child,
  main a[href$="/verified_followers"] > span:first-child,
  main a[href$="/following"] > span:first-child,
  [href$="/following"][dir][role="link"] > span:first-child,
  [href$="/followers"][dir][role="link"] > span:first-child`);
