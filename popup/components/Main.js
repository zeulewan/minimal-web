import { siteForHost, sites } from "../../sites";
import { mobileProtection } from "../../storage-keys";
import { FacebookSection, YouTubeSection } from "./sections/OtherSites";
import { useEffect, useRef, useState } from "react";
import { SettingsContext, usePreferences } from "../utilities/useStorageKeyState";
import AdvancedSection from "./sections/AdvancedSection";
import Footer from "./sections/Footer";
import Header from "./sections/Header";
import InterfaceSection from "./sections/InterfaceSection";
import NavigationSection from "./sections/NavigationSection";
import ProtectionSection from "./sections/ProtectionSection";
import TimelineSection from "./sections/TimelineSection";
import SwitchControl from "./ui/SwitchControl";

const tabs = [
  ["Timeline", TimelineSection],
  ["Navigation", NavigationSection],
  ["Interface", InterfaceSection],
  ["CSS", AdvancedSection],
];

export default function Main() {
  const settings = usePreferences();
  const [activeTab, setActiveTab] = useState(0);

  // Options-page links can open a specific site's controls directly.
  const requested = new URLSearchParams(window.location.search).get("site");
  const explicit = requested === "web" || Object.hasOwn(sites, requested);
  const [site, setSite] = useState(explicit ? requested : "x");
  const [host, setHost] = useState("");
  const desktopX = site === "x" && !mobileProtection(globalThis.navigator);
  const chosen = useRef(explicit);
  useEffect(() => {
    // Ask the content script when the browser withholds tab URLs.
    let live = true;
    chrome.tabs?.query?.({ active: true, currentWindow: true }, (tabs) => {
      if (chrome.runtime.lastError || !live || !tabs?.[0]) return;
      if (!tabs[0].url) {
        if (tabs[0].id != null && chrome.tabs.sendMessage) {
          chrome.tabs.sendMessage(tabs[0].id, "minimal-web:site", (reply) => {
            const result = !chrome.runtime.lastError && reply;
            if (!live) return;
            // Older content scripts report only a site name, never infer a domain from it.
            const identified = typeof result === "string" ? result : result?.site;
            if (typeof result?.host === "string") setHost(result.host);
            if (!chosen.current) setSite(Object.hasOwn(sites, identified) ? identified : "web");
          });
        } else if (!chosen.current) setSite("web");
        return;
      }
      try {
        const url = new URL(tabs[0].url);
        const hostname = ["https:", "http:"].includes(url.protocol) ? url.hostname : "";
        setHost(hostname);
        if (!chosen.current) setSite(siteForHost(hostname) || "web");
      } catch {
        if (!chosen.current) setSite("web");
      }
    });
    return () => {
      live = false;
    };
  }, []);

  function onKeyDown(event) {
    const next = {
      ArrowRight: (activeTab + 1) % tabs.length,
      ArrowLeft: (activeTab + tabs.length - 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActiveTab(next);
    document.getElementById(`tab-${next}`).focus();
  }

  if (settings.loadState === "loading")
    return (
      <p className="p-4" role="status">
        Loading settings…
      </p>
    );
  if (settings.loadState === "error")
    return (
      <p className="p-4" role="alert">
        Couldn’t load your settings. Reopen the popup to try again.
      </p>
    );

  return (
    <SettingsContext.Provider value={settings}>
      <div className="sticky top-0 z-10">
        <Header
          site={site}
          onSite={(key) => {
            chosen.current = true;
            setSite(key);
          }}
        />
        {desktopX && (
          <div role="tablist" aria-label="Settings" onKeyDown={onKeyDown}>
            {tabs.map(([name], i) => (
              <button
                key={name}
                type="button"
                role="tab"
                id={`tab-${i}`}
                aria-selected={activeTab === i}
                aria-controls={`panel-${i}`}
                tabIndex={activeTab === i ? 0 : -1}
                onClick={() => setActiveTab(i)}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>
      <main className={desktopX ? undefined : "site-options"}>
        {site === "web" && <ProtectionSection host={host} />}
        {site === "youtube" && <YouTubeSection />}
        {site === "facebook" && <FacebookSection />}
        {site === "x" && !desktopX && (
          <section>
            <SwitchControl label="Enable on X" storageKey="xEnabled" />
          </section>
        )}
        {desktopX && (
          <>
            {tabs.map(([name, Panel], i) => (
              <div key={name} role="tabpanel" id={`panel-${i}`} aria-labelledby={`tab-${i}`} hidden={activeTab !== i}>
                {activeTab === i && <Panel />}
              </div>
            ))}
          </>
        )}
      </main>
      <Footer />
    </SettingsContext.Provider>
  );
}
