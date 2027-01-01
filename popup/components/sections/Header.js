import { KeyExtensionStatus } from "../../../storage-keys";
import { sites } from "../../../sites";
import useStorageKeyState from "../../utilities/useStorageKeyState";
import SwitchControl from "../ui/SwitchControl";

export default function Header({ site, onSite }) {
  const [enabled] = useStorageKeyState(KeyExtensionStatus);
  return (
    <header>
      <div className="flex items-center justify-between px-4 py-2">
        <h1 className="wordmark">Minimal Web</h1>
        <SwitchControl label={enabled ? "On" : "Paused"} accessibleName="Enable Minimal Web" storageKey={KeyExtensionStatus} />
      </div>
      <div className="sites" role="group" aria-label="Site settings">
        {Object.entries(sites).map(([key, { name }]) => (
          <button type="button" key={key} id={"site-" + key} aria-current={site === key ? "true" : undefined} onClick={() => onSite(key)}>
            {name}
          </button>
        ))}
      </div>
    </header>
  );
}
