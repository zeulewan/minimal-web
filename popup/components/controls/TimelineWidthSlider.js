import { KeyTimelineWidth } from "../../../storage-keys";
import { useStorageState } from "../../utilities/useStorageKeyState";

export default function TimelineWidthSlider() {
  const [width, setWidth] = useStorageState(KeyTimelineWidth);
  return (
    <div className="setting">
      <label htmlFor={KeyTimelineWidth}>Width</label>
      <input
        id={KeyTimelineWidth}
        className="min-w-0 flex-1"
        type="range"
        min={600}
        max={800}
        step={50}
        aria-valuetext={`${width} pixels`}
        value={width}
        onChange={(event) => setWidth(Number(event.target.value))}
      />
      <output htmlFor={KeyTimelineWidth} className="tabular-nums">
        {width} px
      </output>
    </div>
  );
}
