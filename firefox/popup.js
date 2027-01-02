// SPDX-License-Identifier: MIT
(() => {
  const types = ["websiteContent", "browsingActivity"];
  const { permissions } = browser;
  let supported = false, allowed = false, requesting = false, revision = 0;
  let status = "Checking Firefox permissions…";

  function render() {
    const select = document.getElementById("youtubeThumbnails");
    const option = select?.querySelector('option[value="random"]');
    const hint = document.getElementById("youtubeThumbnails-hint");
    if (!option || !hint) return;
    option.disabled = !allowed;
    let controls = document.getElementById("stills-consent");
    if (!controls) {
      controls = document.createElement("div");
      controls.id = "stills-consent";
      controls.className = "hint py-1";
      const message = document.createElement("p");
      message.setAttribute("role", "status");
      const button = document.createElement("button");
      button.type = "button";
      button.style.cssText = "color:var(--accent);text-decoration:underline;min-height:36px";
      button.textContent = "Allow random stills…";
      button.setAttribute("aria-describedby", "youtubeThumbnails-hint stills-status");
      message.id = "stills-status";
      button.addEventListener("click", request);
      controls.append(message, button);
      hint.after(controls);
    }
    const [message, button] = controls.children;
    if (message.textContent !== status) message.textContent = status;
    button.hidden = !supported || allowed;
    button.disabled = requesting;
  }

  async function refresh() {
    const requestId = ++revision;
    let granted;
    try {
      granted = (await permissions.getAll()).data_collection;
    } catch {
      // Treat unavailable permission information like older Firefox versions.
    }
    if (requestId !== revision) return;
    supported = Array.isArray(granted);
    allowed = supported && types.every(type => granted.includes(type));
    if (!supported) status = "Update Firefox to use random video stills.";
    else if (allowed) status = "You can revoke access in Firefox’s Add-ons Manager.";
    else status = "Firefox needs your permission to share website content and browsing activity with YouTube. Once allowed, select Random video still above.";
    render();
  }

  async function request() {
    if (!supported || allowed || requesting) return;
    requesting = true;
    render();
    try {
      // Only this explicit click can trigger Firefox's native consent prompt.
      await permissions.request({ data_collection: types });
    } catch {
      // Cancelling or blocking the prompt leaves local modes available.
    } finally {
      requesting = false;
      await refresh();
    }
  }

  // Settings can mount after the initial storage read or when changing sites.
  new MutationObserver(render).observe(document.getElementById("root"), { childList: true, subtree: true });
  permissions.onAdded.addListener(refresh);
  permissions.onRemoved.addListener(refresh);
  render();
  refresh();
})();
