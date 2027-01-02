# Privacy

On X, YouTube and Facebook, Minimal Web checks the current URL, page layout and labels on tabs and buttons to open your chosen feed and hide selected elements. The settings popup can identify the active site.

On X, Minimal Web responds to clicks to resize the search bar. If you hide the Grok drawer, clicking a Grok button can reopen it.

Before redirecting you from Home, Minimal Web checks whether the YouTube search box or a Facebook text editor is active or contains text. If so, it skips the redirect to avoid interrupting a search or losing a draft.

These checks run on your device. Minimal Web does not save or send your clicks, search text or drafts.

The optional Clean and DeArrow title modes read video titles and IDs on YouTube. Clean adjusts capitalization and punctuation. DeArrow checks a [local snapshot of community titles](data/dearrow/LICENSE.txt). Neither sends IDs or titles to DeArrow. If there is no match, you keep the original title.

Original, grayscale and hidden thumbnails make no extra image requests. The optional random still mode requests a frame from YouTube’s image host (`i.ytimg.com`) for a visible video. YouTube receives the video ID and your IP address. Hiding thumbnails changes their appearance and does not stop YouTube itself from loading them.

Firefox asks for optional website content and browsing activity permissions before you can choose random stills. You can revoke access in the Add-ons Manager. On older versions without this permission prompt, only the local thumbnail modes are available.

## Web protection

With built-in blocking enabled, your browser blocks matching third-party ads and trackers across websites. Minimal Web gives the browser rules to apply locally. It does not collect a log of requests. The scripts that change page layouts still run only on X, YouTube and Facebook.

When you open the popup, Minimal Web uses temporary access to the current tab to suggest its domain. Only sites you choose to pause are saved. That list stays in local extension storage with your settings and filter data.

Version 0.9.1 leaves built-in blocking off by default on desktop so you can use a separate blocker. It starts on in mobile browsers and in version 0.9.0. When built-in blocking is off, Minimal Web downloads no filter lists. When it is on, automatic updates are enabled by default. About once a day while the browser is active, or when you select Check now, the extension downloads the same public domain list from raw.githubusercontent.com. GitHub receives your IP address and ordinary request information. The request includes no cookies, referrer, visited addresses or paused sites. The extension can retry after a failed check. Turn off automatic updates under Web to use the last working copy offline.

[Filter data and license](docs/filters/LICENSE.txt)

## Local storage

Settings and optional X styles stay in the browser’s local extension storage. To prevent redirect loops, the extension can save a timestamp in the current tab’s session storage on YouTube and Facebook. Removing the extension clears its local settings. Closing the tab clears its session storage.

The extension has no analytics, ads, developer server or account. It does not send your browsing history, posts, settings or personal data to the developer. The websites still handle visits under their own privacy policies. CSS you enter can reference external URLs, so only use styles you trust.

[Report a problem on GitHub](https://github.com/zeulewan/minimal-web/issues). Reports are public. Remove private information before posting.
