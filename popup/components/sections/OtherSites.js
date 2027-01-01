import { SegmentedControl } from "../ui/SegmentedControl";
import SwitchControl from "../ui/SwitchControl";

export function YouTubeSection() {
  return (
    <>
      <section>
        <SwitchControl label="Enable on YouTube" storageKey="youtubeEnabled" />
      </section>
      <section>
        <SwitchControl label="Open Home on Subscriptions" storageKey="youtubeSubscriptions" />
        <SwitchControl label="Hide recommendations" storageKey="youtubeRecommendations" />
        <SwitchControl label="Hide Shorts" storageKey="youtubeShorts" />
      </section>
      <p className="hint">Search, playlists and direct video links stay available. Sign in to see subscriptions.</p>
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
      </section>
      <p className="hint">Friends and Recent depend on the feeds Facebook makes available. Groups, messages and direct links stay accessible.</p>
    </>
  );
}
