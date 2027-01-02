import { useState } from "react";
import { mobileProtection } from "../../../storage-keys";
import { useStorageState } from "../../utilities/useStorageKeyState";
import { SegmentedControl } from "../ui/SegmentedControl";
import SwitchControl from "../ui/SwitchControl";

function VideoSetting({ storageKey, label, children }) {
  const [value, setValue] = useStorageState(storageKey);
  const thumbnails = storageKey === "youtubeThumbnails";
  return (
    <>
      <div className="setting flex-wrap">
        <label htmlFor={storageKey}>{label}</label>
        <select
          id={storageKey}
          value={value}
          aria-describedby={thumbnails && value === "random" ? "youtubeThumbnails-hint" : undefined}
          onChange={(event) => setValue(event.target.value)}
        >
          {children}
        </select>
      </div>
      {thumbnails && (
        <p id="youtubeThumbnails-hint" className="hint py-1" hidden={value !== "random"}>
          YouTube receives the video ID and your IP address for random stills.
        </p>
      )}
    </>
  );
}

function SponsorControl() {
  const [value, save] = useStorageState("youtubeSponsorBlock");
  const [warning, setWarning] = useState("");
  async function choose(event) {
    const enable = event.target.checked;
    setWarning("");
    if (enable && globalThis.browser?.runtime?.getURL("").startsWith("moz-extension:")) {
      try {
        const allowed = await globalThis.browser.permissions.request({ data_collection: ["websiteContent", "browsingActivity"] });
        if (!allowed) return setWarning("Firefox permission is needed to check SponsorBlock.");
      } catch {
        return setWarning("Permission unavailable. Update Firefox to use SponsorBlock.");
      }
    }
    save(enable ? "on" : "off");
  }
  return (
    <>
      <label className="setting">
        Skip sponsored segments
        <input id="youtubeSponsorBlock" type="checkbox" role="switch" checked={value === "on"} onChange={choose} />
      </label>
      {warning && (
        <p role="status" className="hint">
          {warning}
        </p>
      )}
    </>
  );
}

export function YouTubeSection() {
  const mobile = mobileProtection(globalThis.navigator);
  return (
    <>
      <section>
        <SwitchControl label="Enable on YouTube" storageKey="youtubeEnabled" />
      </section>
      <section>
        <SponsorControl />
        {!mobile && (
          <VideoSetting storageKey="youtubeSpeed" label="Playback speed">
            <option value="default">YouTube default</option>
            {["1", "1.25", "1.5", "1.75", "2", "2.5", "3", "4"].map((rate) => (
              <option key={rate} value={rate}>
                {rate}×
              </option>
            ))}
          </VideoSetting>
        )}
        <VideoSetting storageKey="youtubeThumbnails" label="Thumbnails">
          <option value="original">Original</option>
          <option value="grayscale">Grayscale</option>
          <option value="hidden">Hidden</option>
          <option value="random">Random video still</option>
        </VideoSetting>
        <VideoSetting storageKey="youtubeTitles" label="Video titles">
          <option value="original">Original</option>
          <option value="clean">Clean</option>
          <option value="dearrow">DeArrow</option>
        </VideoSetting>
      </section>
      <a className="hint px-1" href="https://zeulewan.github.io/minimal-web/privacy.html#youtube" target="_blank" rel="noreferrer">
        Privacy and credits
      </a>
    </>
  );
}

export function FacebookSection() {
  return (
    <>
      <section>
        <SwitchControl label="Enable on Facebook" storageKey="facebookEnabled" />
      </section>
      <section>
        <SegmentedControl
          label="Home feed"
          storageKey="facebookHome"
          segments={[
            ["friends", "Friends"],
            ["recent", "Recent"],
            ["hide", "Hide"],
            ["default", "Default"],
          ]}
        />
        <SwitchControl label="Hide suggested posts" storageKey="facebookSuggestions" />
        <SwitchControl label="Hide Reels" storageKey="facebookReels" />
        <SwitchControl label="Hide Stories" storageKey="facebookStories" />
        <SwitchControl label="Hide labeled sponsored posts" storageKey="facebookSponsored" />
      </section>
      <p className="hint">Friends and Recent depend on the feeds Facebook makes available. Groups, messages and direct links stay accessible.</p>
    </>
  );
}
