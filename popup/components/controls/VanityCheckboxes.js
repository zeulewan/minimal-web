import { useContext, useEffect, useRef } from "react";
import { KeyFollowCount, KeyLikeCount, KeyReplyCount, KeyRetweetCount } from "../../../storage-keys";
import { SettingsContext } from "../../utilities/useStorageKeyState";

const counts = [
  [KeyReplyCount, "Replies"],
  [KeyRetweetCount, "Reposts"],
  [KeyLikeCount, "Likes"],
  [KeyFollowCount, "Followers and following"],
];

export default function VanityCheckboxes() {
  const { values, save } = useContext(SettingsContext);
  const master = useRef(null);
  const hidden = (key) => values[key] === "hide" || values[key] === "off";
  const total = counts.filter(([key]) => hidden(key)).length;

  useEffect(() => {
    master.current.indeterminate = total > 0 && total < counts.length;
  }, [total]);

  const toggleAll = (event) => {
    const value = event.target.checked ? "hide" : "show";
    save(Object.fromEntries(counts.map(([key]) => [key, value])));
  };

  return (
    <fieldset>
      <legend className="sr-only">Hide counts</legend>
      <label className="setting">
        Hide all four counts
        <input type="checkbox" ref={master} checked={total === counts.length} onChange={toggleAll} />
      </label>
      <div className="counts">
        {counts.map(([key, name]) => (
          <label key={key}>
            <input type="checkbox" id={key} checked={hidden(key)} onChange={(event) => save({ [key]: event.target.checked ? "hide" : "show" })} />
            {name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
