import { KeyExtensionStatus } from "../../../storage-keys";
import { sites } from "../../../sites";
import useStorageKeyState from "../../utilities/useStorageKeyState";
import SwitchControl from "../ui/SwitchControl";

export default function Header({ site, onSite }) {
  const [enabled] = useStorageKeyState(KeyExtensionStatus);
  return (
    <header>
      <div className="flex items-center justify-between px-4 py-2">
        <h1 className="flex items-center gap-2 text-lg font-bold">
          <img src="images/MinimalWeb-32.png" width="26" height="26" alt="" />
          Minimal Web
        </h1>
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
