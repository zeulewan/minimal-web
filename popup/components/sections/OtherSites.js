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

export function YouTubeSection() {
  return (
    <>
      <section>
        <SwitchControl label="Enable on YouTube" storageKey="youtubeEnabled" />
      </section>
      <section>
        <SwitchControl label="Open Home on Subscriptions" storageKey="youtubeSubscriptions" />
        <SwitchControl label="Hide recommendations on Home, search and videos" storageKey="youtubeRecommendations" />
        <SwitchControl label="Hide Shorts" storageKey="youtubeShorts" />
        <SwitchControl label="Hide ad cards and banners" storageKey="youtubeAdCards" activeHint="Video ads can still play." />
      </section>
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
