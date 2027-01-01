import useStorageKeyState from "../../utilities/useStorageKeyState";

export default function SwitchControl({ label, storageKey, accessibleName, activeHint }) {
  const [checked, setChecked] = useStorageKeyState(storageKey);
  const hintId = checked && activeHint ? `${storageKey}-hint` : undefined;
  return (
    <>
      <label className="setting">
        {label}
        <input
          type="checkbox"
          role="switch"
          aria-label={accessibleName}
          aria-describedby={hintId}
          id={storageKey}
          checked={checked}
          onChange={(event) => setChecked(event.target.checked)}
        />
      </label>
      {hintId && (
        <p id={hintId} className="hint leading-4">
          {activeHint}
        </p>
      )}
    </>
  );
}
