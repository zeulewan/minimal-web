import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { defaultPreferences } from "../../storage-keys";
import { getStorage, setStorage } from "../../storage";

export const SettingsContext = createContext(null);
const keys = Object.keys(defaultPreferences);

// Each popup has one subscription and one initial read, even when switching tabs.
export function usePreferences() {
  const [values, setValues] = useState({});
  const [loadState, setLoadState] = useState("loading");
  const [saveState, setSaveState] = useState("idle");
  const pending = useRef(new Map());
  const failed = useRef(new Map());
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    const changed = (changes, area) => {
      if (area !== "local") return;
      const updated = {};
      for (const key of keys) {
        // An echo of an earlier keystroke must not overwrite a newer CSS edit.
        if (key in changes && !pending.current.has(key) && !failed.current.has(key)) {
          updated[key] = changes[key].newValue ?? defaultPreferences[key];
        }
      }
      if (Object.keys(updated).length) setValues((current) => ({ ...current, ...updated }));
    };
    chrome.storage.onChanged.addListener(changed);
    getStorage(keys)
      .then((stored) => {
        if (!mounted.current) return;
        // Edits and storage events received during the read take precedence.
        setValues((current) => ({ ...stored, ...current }));
        setLoadState("ready");
      })
      .catch(() => {
        if (mounted.current) setLoadState("error");
      });
    return () => {
      mounted.current = false;
      chrome.storage.onChanged.removeListener(changed);
    };
  }, []);

  const save = useCallback(async (changes) => {
    for (const key of Object.keys(changes)) {
      pending.current.set(key, changes);
      failed.current.delete(key);
    }
    setValues((current) => ({ ...current, ...changes }));
    setSaveState("saving");
    // Issue the write before the popup can close. Never debounce across keys.
    try {
      await setStorage(changes);
    } catch {
      for (const [key, value] of Object.entries(changes)) {
        if (pending.current.get(key) === changes) failed.current.set(key, value);
      }
    } finally {
      for (const key of Object.keys(changes)) {
        if (pending.current.get(key) === changes) pending.current.delete(key);
      }
      if (mounted.current) setSaveState(failed.current.size ? "error" : pending.current.size ? "saving" : "saved");
    }
  }, []);

  return { values, loadState, saveState, save, retry: () => save(Object.fromEntries(failed.current)) };
}

export function useStorageState(key) {
  const { values, save } = useContext(SettingsContext);
  const update = useCallback((value) => save({ [key]: value }), [key, save]);
  return [values[key] ?? defaultPreferences[key], update];
}

export default function useStorageKeyState(key) {
  const [value, update] = useStorageState(key);
  return [value === "on", (checked) => update(checked ? "on" : "off")];
}
