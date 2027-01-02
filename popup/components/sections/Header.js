import { KeyExtensionStatus } from "../../../storage-keys";
import { sites } from "../../../sites";
import useStorageKeyState from "../../utilities/useStorageKeyState";
import SwitchControl from "../ui/SwitchControl";

const panels = { ...sites, web: { name: "Web", label: "Web protection" } };

export default function Header({ site, onSite }) {
  const [enabled] = useStorageKeyState(KeyExtensionStatus);
  return (
    <header>
      <div className="flex items-center justify-between px-4 py-2">
        <h1 className="wordmark">Minimal Web</h1>
        <SwitchControl label={enabled ? "On" : "Paused"} accessibleName="Enable Minimal Web" storageKey={KeyExtensionStatus} />
      </div>
      <div className="sites" role="group" aria-label="Sites and protection">
        {Object.entries(panels).map(([key, { name, label }]) => (
          <button type="button" key={key} id={"site-" + key} aria-label={label} title={label} aria-current={site === key ? "true" : undefined} onClick={() => onSite(key)}>
            {name}
          </button>
        ))}
      </div>
    </header>
  );
}
