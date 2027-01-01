import selectors from "../../selectors";
import svgAssets from "../svgAssets";

const shortcuts = {
  lists: "Lists",
  communities: "Communities",
  topics: "Topics",
  xPremium: "Premium",
};

function createShortcut(profile, key, name, href) {
  const link = profile.cloneNode(true);
  const icon = link.querySelector("svg");
  const label = link.querySelector("div + div:last-child span");
  if (!icon || (!label && link.textContent.trim())) return;

  // Never duplicate the profile's identity or its selected state.
  link.removeAttribute("id");
  link.removeAttribute("data-testid");
  link.removeAttribute("aria-current");
  link.removeAttribute("aria-describedby");
  link.removeAttribute("title");
  link.querySelectorAll("[id]").forEach(node => node.removeAttribute("id"));
  link.setAttribute("href", href);
  link.setAttribute("aria-label", name);
  link.classList.add("mt-sidebar-button");
  link.dataset.mtShortcut = key;
  if (label) label.textContent = name;

  const parser = new document.defaultView.DOMParser();
  const svg = parser.parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">${svgAssets[key].normal}</svg>`,
    "image/svg+xml"
  );
  icon.replaceChildren(...svg.documentElement.childNodes);
  return link;
}

// Only classic X exposes the template for these optional shortcuts. When X
// supplies its own after a resize, remove ours and leave the native node alone.
export function syncSidebarShortcuts(data, settings) {
  const nav = document.querySelector(selectors.leftSidebarLinks);
  if (!nav) return;
  const profile = nav.querySelector(':scope > a[data-testid="AppTabBar_Profile_Link"]');
  const path = profile?.pathname.replace(/\/$/, "");
  const validProfile = profile?.origin === window.location.origin && /^\/\w+$/.test(path);

  for (const [key, name] of Object.entries(shortcuts)) {
    const state = data[settings[key]];
    if (!state) continue;
    const own = nav.querySelector(`.mt-sidebar-button[data-mt-shortcut="${key}"]`);
    const href = key === "xPremium" ? "/settings/premium" : `${path}/${key}`;
    const native = nav.querySelector(`${selectors.sidebarLinks[key]}:not(.mt-sidebar-button)`);
    if (state !== "on" || !validProfile || native || !profile.querySelector("svg")) {
      own?.remove();
      continue;
    }

    if (own?.getAttribute("href") === href && !!own.querySelector("span") === !!profile.querySelector("span")) continue;
    const link = createShortcut(profile, key, name, href);
    own?.remove();
    if (link) profile.before(link);
  }
}
