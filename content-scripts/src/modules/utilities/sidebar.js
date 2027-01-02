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
  const label = link.querySelector("span[data-label], div + div:last-child span");
  if (!icon || (!label && link.textContent.trim())) return;

  // Never duplicate the profile's identity or its selected state.
  link.removeAttribute("id");
  link.removeAttribute("data-testid");
  link.removeAttribute("aria-current");
  link.removeAttribute("aria-labelledby");
  link.removeAttribute("aria-describedby");
  link.removeAttribute("title");
  link.querySelectorAll("[id]").forEach(node => node.removeAttribute("id"));
  link.setAttribute("href", href);
  link.setAttribute("aria-label", name);
  link.classList.add("mt-sidebar-button");
  link.dataset.mtShortcut = key;
  if (label) {
    label.textContent = name;
    if (label.hasAttribute("data-label")) label.dataset.label = name;
  }

  // The current rail identifies Profile by its icon even in other languages.
  // Keeping that marker would make the Profile preference hide our links too.
  icon.removeAttribute("data-icon");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("fill", "currentColor");
  const parser = new document.defaultView.DOMParser();
  const svg = parser.parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">${svgAssets[key].normal}</svg>`,
    "image/svg+xml"
  );
  icon.replaceChildren(...svg.documentElement.childNodes);
  return link;
}

// Yield to native links when X supplies its own after a resize or account switch.
export function syncSidebarShortcuts(data, settings) {
  const nav = document.querySelector(selectors.currentNav) || document.querySelector(selectors.leftSidebarLinks);
  if (!nav) return;
  const modern = nav.matches(selectors.currentNav);
  const profile = nav.querySelector(selectors.sidebarLinks.profile);
  const path = profile?.pathname?.replace(/\/$/, "");
  const validProfile = profile?.origin === window.location.origin && /^\/\w+$/.test(path) && profile.querySelector("svg");

  for (const [key, name] of Object.entries(shortcuts)) {
    // A native Communities link can still be toggled on clients that offer it.
    if (modern && key === "communities") continue;
    const state = data[settings[key]];
    if (!state) continue;
    const own = nav.querySelector(`.mt-sidebar-button[data-mt-shortcut="${key}"]`);
    const href = key === "xPremium" ? (modern ? "/i/premium" : "/settings/premium") : `${path}/${key}`;
    const native = nav.querySelector(`${selectors.sidebarLinks[key]}:not(.mt-sidebar-button)`);
    if (state !== "on" || !validProfile || native) {
      own?.remove();
      continue;
    }

    if (own?.getAttribute("href") === href && !!own.querySelector("span") === !!profile.querySelector("span")) continue;
    const link = createShortcut(profile, key, name, href);
    own?.remove();
    if (link) profile.before(link);
  }
}
