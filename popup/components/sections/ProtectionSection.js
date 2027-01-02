import { useCallback, useEffect, useRef, useState } from "react";
import { isHost } from "../../../background/filter-rules";
import { KeyExtensionStatus } from "../../../storage-keys";
import useStorageKeyState from "../../utilities/useStorageKeyState";
import SwitchControl from "../ui/SwitchControl";

function useProtection(builtIn) {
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
    if (!builtIn || !status?.updating || pending) return;
    const timer = setTimeout(request, 1000);
    return () => clearTimeout(timer);
  }, [builtIn, status, pending, request]);

  return { status, pending, request };
}

function CurrentExclusion({ rule, current, pending, request }) {
  const { id, label, scope, sites } = rule;
  const parent = sites.find((site) => current.endsWith("." + site));
  const excluded = sites.includes(current);
  const action = excluded ? "Include" : "Exclude";
  return (
    <div className="setting">
      <span>{label}</span>
      {parent ? (
        <span className="hint">
          Excluded by <bdi>{parent}</bdi>
        </span>
      ) : (
        <button
          id={id}
          type="button"
          disabled={!!pending}
          aria-label={action + " this site for " + label.toLowerCase()}
          aria-describedby="current-host host-hint"
          onClick={() => request("pause-site", { scope, host: current, paused: !excluded })}
        >
          {action}
        </button>
      )}
    </div>
  );
}

function DomainExclusions({ rule, current, pending, request }) {
  const { input, label, scope, sites, active } = rule;
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);
  const domain = value.trim().toLowerCase();
  const match = sites.some((site) => domain === site || domain.endsWith("." + site));
  // Keep every exception manageable, but don't duplicate a visible shortcut.
  const shortcut = active && current && !sites.some((site) => current.endsWith("." + site));
  const others = sites.filter((site) => !shortcut || site !== current);
  const error = input + "-error";

  function pause(event) {
    event.preventDefault();
    if (!isHost(domain)) return setInvalid(true);
    if (!match && !pending) request("pause-site", { scope, host: domain, paused: true });
  }

  return (
    <form onSubmit={pause} aria-label={label + " exclusions"}>
      <label className="font-semibold" htmlFor={input}>
        {label}
      </label>
      <div className="setting">
        <input
          id={input}
          type="text"
          placeholder="example.org"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={invalid}
          aria-describedby={invalid ? error : "host-hint"}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setInvalid(false);
          }}
        />
        <button type="submit" aria-label={(match ? "Excluded" : "Exclude domain") + " for " + label.toLowerCase()} disabled={!!pending || match || !domain}>
          {match ? "Excluded" : "Exclude"}
        </button>
      </div>
      {invalid && (
        <p id={error} role="alert">
          Enter just the domain, such as example.org.
        </p>
      )}
      {others.length > 0 && (
        <ul aria-label={"Excluded sites for " + label.toLowerCase()}>
          {others.map((site) => (
            <li key={site} className="setting">
              <bdi>{site}</bdi>
              <button
                type="button"
                disabled={!!pending}
                aria-label={"Include " + site + " for " + label.toLowerCase()}
                onClick={() => request("pause-site", { scope, host: site, paused: false })}
              >
                Include
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

function SiteExceptions({ host, builtIn, status, pending, request }) {
  const current = isHost(host) ? host : "";
  const [expanded, setExpanded] = useState(!current);
  const rules = [
    { scope: "network", label: "Ads and trackers", id: "exclude-site", input: "pause-host", sites: status.pausedSites, active: builtIn },
    { scope: "cookies", label: "Cookie notices", id: "exclude-cookies", input: "pause-cookie-host", sites: status.cookiePausedSites || [], active: true },
  ];
  return (
    <section className="protection">
      {current && (
        <>
          <bdi className="font-semibold" id="current-host">
            {current}
          </bdi>
          {rules
            .filter((rule) => rule.active)
            .map((rule) => (
              <CurrentExclusion key={rule.scope} rule={rule} current={current} pending={pending} request={request} />
            ))}
        </>
      )}
      <p className="hint" id="host-hint">
        Exclusions include subdomains. Reload after changes. Feed settings stay separate.
      </p>
      <details open={expanded} onToggle={(event) => setExpanded(event.currentTarget.open)}>
        <summary>Manage exclusions</summary>
        {rules.map((rule) => (
          <DomainExclusions key={rule.scope} rule={rule} current={current} pending={pending} request={request} />
        ))}
      </details>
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
      <ProtectionControls host={host} builtIn={builtIn} />
    </>
  );
}

function ProtectionControls({ host, builtIn }) {
  const [enabled] = useStorageKeyState(KeyExtensionStatus);
  const { status, pending, request } = useProtection(builtIn);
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
      <SiteExceptions host={host} builtIn={builtIn} status={status} pending={pending} request={request} />
      {!enabled && (
        <p className="hint" role="status">
          Blocking is paused until you turn Minimal Web back on.
        </p>
      )}
      {builtIn && (
        <>
          <section>
            <SwitchControl label="Block ads" storageKey="blockAds" />
            <SwitchControl label="Block third-party trackers" storageKey="blockTrackers" />
          </section>
          <section className="protection">
            <SwitchControl label="Update filters automatically" storageKey="autoUpdateFilters" activeHint="Checks GitHub daily while your browser is running." />
            <div className="setting">
              <div role="status" className="hint">
                <p>{status.updatedAt ? "Lists from " + new Date(status.updatedAt).toLocaleDateString() : "Included lists"}</p>
                <p>
                  {status.checkedAt
                    ? "Last checked " + new Date(status.checkedAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })
                    : "No successful checks yet"}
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
        </>
      )}
      {status.error && <p role="alert">{status.error}</p>}
    </>
  );
}
