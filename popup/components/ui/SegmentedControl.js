import { useStorageState } from "../../utilities/useStorageKeyState";

export function SegmentedControl({ label, storageKey, segments }) {
  const [selected, setSelected] = useStorageState(storageKey);

  return (
    <div className="setting flex-wrap">
      <span id={storageKey}>{label}</span>
      <div role="radiogroup" aria-labelledby={storageKey} className="segments">
        {segments.map(([value, title]) => (
          <label key={value}>
            <input type="radio" className="sr-only" name={storageKey} checked={value === selected} value={value} onChange={() => setSelected(value)} />
            <span>{title}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
