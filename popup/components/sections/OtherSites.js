import { useState } from "react";
import { mobileProtection } from "../../../storage-keys";
import { useStorageState } from "../../utilities/useStorageKeyState";
import { SegmentedControl } from "../ui/SegmentedControl";
import SwitchControl from "../ui/SwitchControl";

function VideoSetting({ storageKey, label, children, hint }) {
  const [value, setValue] = useStorageState(storageKey);
  const hintId = storageKey + "-hint";
  return (
    <section>
      <div className="setting flex-wrap">
        <label htmlFor={storageKey}>{label}</label>
        <select id={storageKey} value={value} aria-describedby={hintId} onChange={(event) => setValue(event.target.value)}>
          {children}
        </select>
      </div>
      <p id={hintId} className="hint py-1">
        {hint}
      </p>
    </section>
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
    <section>
      <label className="setting">
        Skip sponsored segments
        <input id="youtubeSponsorBlock" type="checkbox" role="switch" checked={value === "on"} aria-describedby="sponsor-info" onChange={choose} />
      </label>
      <p className="hint" id="sponsor-info">
        When enabled,{" "}
        <a href="https://sponsor.ajay.app/" target="_blank" rel="noreferrer">
          SponsorBlock
        </a>{" "}
        receives your IP address and the first four characters of a hash of the playing video’s ID. You can undo a skip. Data by SponsorBlock contributors,{" "}
        <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">
          CC BY-NC-SA 4.0
        </a>
        .
      </p>
      {warning && (
        <p role="status" className="hint">
          {warning}
        </p>
      )}
    </section>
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
        <SwitchControl label="Start on Subscriptions and hide Home" storageKey="youtubeSubscriptions" />
        <SwitchControl label="Hide the channel row in Subscriptions" storageKey="youtubeSubscriptionBar" />
        {!mobile && <SwitchControl label="Hide the desktop sidebar and menu" storageKey="youtubeSidebar" />}
        <SwitchControl
          label="Simplify the YouTube header"
          storageKey="youtubeHeader"
          activeHint={mobile ? "Hides the YouTube logo and keeps Search." : "Hides the logo, Create, voice search and notifications. Keeps text search and your account."}
        />
        <SwitchControl label="Hide recommendations on Home, search and videos" storageKey="youtubeRecommendations" />
        <SwitchControl label="Hide Shorts" storageKey="youtubeShorts" />
        <SwitchControl label="Hide ad cards and banners" storageKey="youtubeAdCards" activeHint="Video ads can still play." />
      </section>
      <VideoSetting storageKey="youtubeSpeed" label="Playback speed" hint="Sets the starting speed for regular videos. You can still change it in the player.">
        <option value="default">YouTube default</option>
        {["1", "1.25", "1.5", "1.75", "2", "2.5", "3", "4"].map((rate) => (
          <option key={rate} value={rate}>
            {rate}×
          </option>
        ))}
      </VideoSetting>
      <SponsorControl />
      <VideoSetting storageKey="youtubeThumbnails" label="Thumbnails" hint="Random stills come from YouTube. Each request shares the video ID and your IP address with YouTube.">
        <option value="original">Original</option>
        <option value="grayscale">Grayscale</option>
        <option value="hidden">Hidden</option>
        <option value="random">Random video still</option>
      </VideoSetting>
      <VideoSetting
        storageKey="youtubeTitles"
        label="Video titles"
        hint={
          <>
            Clean tones down capitals and punctuation.{" "}
            <a href="https://dearrow.ajay.app/" target="_blank" rel="noreferrer">
              DeArrow
            </a>{" "}
            uses offline community titles where available.{" "}
            <a href="https://github.com/ajayyy/SponsorBlock/wiki/Database-and-API-License" target="_blank" rel="noreferrer">
              CC BY-NC-SA 4.0
            </a>
          </>
        }
      >
        <option value="original">Original</option>
        <option value="clean">Clean</option>
        <option value="dearrow">DeArrow</option>
      </VideoSetting>
      <p className="hint">Search, playlists and direct links still work. Sign in to see subscriptions.</p>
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
