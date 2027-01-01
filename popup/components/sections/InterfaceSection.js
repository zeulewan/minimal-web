import {
  KeyHideGrokDrawer,
  KeyHideMessagesDrawer,
  KeyInterFont,
  KeyRecentMedia,
  KeyRemoveTimelineBorders,
  KeyRemoveTweetBorders,
  KeySearchBar,
  KeyTitleNotifications,
  KeyTransparentSearch,
  KeyTweetButton,
  KeyTweetButtonPosition,
} from "../../../storage-keys";
import { SegmentedControl } from "../ui/SegmentedControl";
import SwitchControl from "../ui/SwitchControl";

export default function InterfaceSection() {
  return (
    <>
      <section>
        <SwitchControl label="Use the Inter font" storageKey={KeyInterFont} />
        <SwitchControl label="Hide timeline borders" storageKey={KeyRemoveTimelineBorders} />
        <SwitchControl label="Hide borders between posts" storageKey={KeyRemoveTweetBorders} />
        <SwitchControl label="Show recent media on profiles" storageKey={KeyRecentMedia} />
        <SwitchControl label="Show unread count in tab title" storageKey={KeyTitleNotifications} />
      </section>
      <section>
        <SwitchControl label="Show search bar" storageKey={KeySearchBar} />
        <SwitchControl label="Make search bar transparent" storageKey={KeyTransparentSearch} />
        <SwitchControl label="Show Post button" storageKey={KeyTweetButton} />
        <SegmentedControl
          label="Post button position"
          storageKey={KeyTweetButtonPosition}
          segments={[
            ["floating", "Floating"],
            ["sidebar", "Sidebar"],
          ]}
        />
      </section>
      <section>
        <SwitchControl label="Hide Grok drawer" storageKey={KeyHideGrokDrawer} />
        <SwitchControl label="Hide chat drawer" storageKey={KeyHideMessagesDrawer} />
      </section>
      <div className="flex flex-wrap justify-around gap-2 text-sm">
        <a href="https://x.com/i/display" target="_blank" rel="noreferrer">
          X display settings
        </a>
        <a href="https://x.com/settings/mute_and_block" target="_blank" rel="noreferrer">
          Mute and block on X
        </a>
      </div>
    </>
  );
}
