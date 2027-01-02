import {
  KeyFollowingTimeline,
  KeyHideCommunityTabs,
  KeyHideForYouTimeline,
  KeyHidePinnedTabs,
  KeyHideViewCount,
  KeyRemovePromotedPosts,
  KeyRemoveTimelineTabs,
  KeyRemoveTopicsToFollow,
  KeyStickyHeader,
  KeyTrendsHomeTimeline,
} from "../../../storage-keys";
import TimelineWidthSlider from "../controls/TimelineWidthSlider";
import VanityCheckboxes from "../controls/VanityCheckboxes";
import SwitchControl from "../ui/SwitchControl";

export default function TimelineSection() {
  return (
    <>
      <section className="timeline-options">
        <SwitchControl label="Enable on X" storageKey="xEnabled" />
        <TimelineWidthSlider />
        <SwitchControl label="Keep the header in view" storageKey={KeyStickyHeader} />
        <SwitchControl label="Show trends on Home" storageKey={KeyTrendsHomeTimeline} />
        <SwitchControl label="Open Home on Following" storageKey={KeyFollowingTimeline} />
        <SwitchControl label="Hide the For you tab" storageKey={KeyHideForYouTimeline} activeHint="Following can still show reposts and suggestions." />
        <SwitchControl label="Hide community tabs" storageKey={KeyHideCommunityTabs} activeHint="If X doesn’t identify a community, use Hide all pinned tabs." />
        <SwitchControl label="Hide all pinned tabs" storageKey={KeyHidePinnedTabs} activeHint="Hides lists and communities. Following and For you keep their own settings." />
        <SwitchControl label="Hide all timeline tabs" storageKey={KeyRemoveTimelineTabs} />
        <SwitchControl label="Writer mode" storageKey="writerMode" activeHint="Hides the feed and sidebars while you write on Home." />
      </section>
      <section className="timeline-options">
        <SwitchControl label="Hide promoted posts" storageKey={KeyRemovePromotedPosts} />
        <SwitchControl label="Hide topic suggestions" storageKey={KeyRemoveTopicsToFollow} />
        <SwitchControl label="Hide post views" storageKey={KeyHideViewCount} />
      </section>
      <section>
        <VanityCheckboxes />
      </section>
    </>
  );
}
