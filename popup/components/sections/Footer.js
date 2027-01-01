import { useContext, useEffect, useState } from "react";
import { KeyExtensionStatus } from "../../../storage-keys";
import { SettingsContext } from "../../utilities/useStorageKeyState";

export default function Footer() {
  const { values, saveState, retry } = useContext(SettingsContext);
  const paused = values[KeyExtensionStatus] !== "on";
  const [isPopup, setIsPopup] = useState(false);

  useEffect(() => {
    // A toolbar popup has no containing tab. Browsers block window.close()
    // in a settings tab opened directly by the user.
    chrome.tabs?.getCurrent?.((tab) => setIsPopup(!chrome.runtime.lastError && !tab));
  }, []);

  return (
    <footer className="flex items-center justify-between gap-3 px-4 py-2">
      {saveState === "error" ? (
        <p role="alert">
          Couldn’t save changes.{" "}
          <button type="button" className="underline" onClick={retry}>
            Try again
          </button>
        </p>
      ) : (
        <p role="status">{saveState === "saving" ? "Saving…" : paused ? "Paused. Settings still save." : saveState === "saved" ? "Changes saved" : "Changes save automatically"}</p>
      )}
      {isPopup && (
        <button className="done" type="button" onClick={() => window.close()}>
          Done
        </button>
      )}
    </footer>
  );
}
