import { useCallback, useEffect, useRef, useState } from "react";
import { isHost } from "../../../background/filter-rules";
import { KeyExtensionStatus } from "../../../storage-keys";
import useStorageKeyState from "../../utilities/useStorageKeyState";
import SwitchControl from "../ui/SwitchControl";

function useProtection() {
  const [status, setStatus] = useState(null);
  const [pending, setPending] = useState("");
  const mounted = useRef(false);

  const request = useCallback((action = "protection-status", data) => {
    setPending(action);
    function finish(result) {
      if (!mounted.current) return;
      setStatus(result || { available: false, error: "Couldn’t reach web protection. Try again or reopen Minimal Web." });
      setPending("");
    }
    try {
      chrome.runtime.sendMessage({ type: "minimal-web:" + action, ...data }, (reply) => finish(chrome.runtime.lastError ? null : reply));
    } catch {
      finish(null);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    request();
    return () => {
      mounted.current = false;
    };
  }, [request]);

  // The background page may already be updating when this panel opens.
  useEffect(() => {
    if (!status?.updating || pending) return;
    const timer = setTimeout(request, 1000);
    return () => clearTimeout(timer);
  }, [status, pending, request]);

  return { status, pending, request };
}

function SiteExceptions({ host, pausedSites, pending, request }) {
  // Keep a manual edit if the browser reports the current tab late.
  const [edit, setEdit] = useState(null);
  const [invalid, setInvalid] = useState(false);
  const value = edit ?? (isHost(host) ? host : "");
  const domain = value.trim().toLowerCase();
  const match = pausedSites.find((site) => domain === site || domain.endsWith("." + site));

  function pause(event) {
    event.preventDefault();
    if (!isHost(domain)) return setInvalid(true);
    if (!match && !pending) request("pause-site", { host: domain, paused: true });
  }

  return (
    <section className="protection">
      <form onSubmit={pause}>
        <label className="font-semibold" htmlFor="pause-host">
          Pause blocking for a site
        </label>
        <div className="setting">
          <input
            id="pause-host"
            type="text"
            placeholder="example.org"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={invalid}
            aria-describedby={invalid ? "host-error" : "host-hint"}
            value={value}
            onChange={(event) => {
              setEdit(event.target.value);
              setInvalid(false);
            }}
          />
          <button type="submit" disabled={!!pending || !!match || !domain}>
            {match ? "Paused" : "Pause"}
          </button>
        </div>
        {invalid && (
          <p id="host-error" role="alert">
            Enter just the domain, such as example.org.
          </p>
        )}
        <p className="hint" id="host-hint">
          Includes subdomains. Reload the page after a change. Feed settings stay separate.
        </p>
      </form>
      {pausedSites.length > 0 && (
        <ul aria-label="Paused sites">
          {pausedSites.map((site) => (
            <li key={site} className="setting">
              <bdi>{site}</bdi>
              <button type="button" disabled={!!pending} aria-label={"Resume blocking for " + site} onClick={() => request("pause-site", { host: site, paused: false })}>
                Resume
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function ProtectionSection({ host }) {
  const [builtIn] = useStorageKeyState("builtInProtection");
  return (
    <>
      <section>
        <SwitchControl label="Built-in ad and tracker blocking" storageKey="builtInProtection" />
        {!builtIn && <p className="hint">Using uBlock on desktop? Leave this off so uBlock handles ads and trackers.</p>}
      </section>
      {builtIn ? <ProtectionControls host={host} /> : <p className="hint">Your X, YouTube and Facebook feed settings work independently.</p>}
    </>
  );
}

function ProtectionControls({ host }) {
  const [enabled] = useStorageKeyState(KeyExtensionStatus);
  const { status, pending, request } = useProtection();
  const updating = pending === "update-filters" || status?.updating;
  if (!status) return <p role="status">Checking web protection…</p>;
  if (!status.available) {
    return (
      <section className="protection">
        <p role="alert">{status.error || "Web protection is unavailable in this browser."}</p>
        <button type="button" disabled={!!pending} onClick={() => request()}>
          Try again
        </button>
      </section>
    );
  }
  return (
    <>
      <section>
        {!enabled && (
          <p className="hint" role="status">
            Blocking is paused until you turn Minimal Web back on.
          </p>
        )}
        <SwitchControl label="Block third-party ads" storageKey="blockAds" />
        <SwitchControl label="Block third-party trackers" storageKey="blockTrackers" />
        <p className="hint">Filtering runs in your browser. Tab access lets us fill in the current domain below.</p>
      </section>
      <SiteExceptions host={host} pausedSites={status.pausedSites} pending={pending} request={request} />
      <section className="protection">
        <SwitchControl label="Update filters automatically" storageKey="autoUpdateFilters" activeHint="Checks GitHub daily while your browser is running." />
        <div className="setting">
          <div role="status" className="hint">
            <p>{status.updatedAt ? "Lists from " + new Date(status.updatedAt).toLocaleDateString() : "Included lists"}</p>
            <p>
              {status.checkedAt ? "Last checked " + new Date(status.checkedAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }) : "No successful checks yet"}
            </p>
          </div>
          <button type="button" id="update-filters" disabled={!!pending || updating} onClick={() => request("update-filters")}>
            {updating ? "Checking…" : "Check now"}
          </button>
        </div>
        <p className="hint">
          {status.ads.toLocaleString()} ad domains · {status.trackers.toLocaleString()} tracker domains
        </p>
      </section>
      {status.error && <p role="alert">{status.error}</p>}
    </>
  );
}
