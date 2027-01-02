# Privacy

On X, YouTube and Facebook, Minimal Web checks the current URL, page layout and labels on tabs and buttons to open your chosen feed and hide selected elements. The settings popup can identify the active site.

Starting with 0.10.8, Minimal Web looks for cookie notices on HTTP and HTTPS pages where you allow access. It checks page elements and dialog labels locally, hides recognized notices and restores scrolling when possible. It does not read or set cookies, select consent options or send page text anywhere. Hiding a notice does not prevent a site from setting cookies. To see the notice, exclude the site under Web → Cookie notices.

On X, Minimal Web responds to clicks to resize the search bar. If you hide the Grok drawer, clicking a Grok button can reopen it.

Before redirecting you from Home, Minimal Web checks whether the YouTube search box or a Facebook text editor is active or contains text. If so, it skips the redirect to avoid interrupting a search or losing a draft.

These checks run on your device. Minimal Web does not save or send your clicks, search text or drafts.

## YouTube settings and credits

The optional Clean and DeArrow title modes read video titles and IDs on YouTube. Clean adjusts capitalization and punctuation. DeArrow checks a [local snapshot of community titles](data/dearrow/LICENSE.txt) from DeArrow contributors (CC BY-NC-SA 4.0). Neither sends IDs or titles to DeArrow. If there is no match, you keep the original title.

Original, grayscale and hidden thumbnails make no extra image requests. The optional random still mode requests a frame from YouTube’s image host (`i.ytimg.com`) for a visible video. YouTube receives the video ID and your IP address. Hiding thumbnails changes their appearance and does not stop YouTube itself from loading them.

Starting in 0.10.1, Safari and Chrome skip sponsored segments by default unless you saved an off preference. Firefox requires opt-in. When skipping is on and a YouTube video plays, Minimal Web sends the first four hexadecimal digits of the SHA-256 hash of its video ID to sponsor.ajay.app. SponsorBlock receives your IP address and this partial hash, which can narrow down what you watched. The request omits cookies and the referring page. Minimal Web matches the complete video ID locally. Turn off Skip sponsored segments under YouTube to stop future lookups. [Segment data by SponsorBlock contributors, CC BY-NC-SA 4.0](https://github.com/ajayyy/SponsorBlock/wiki/Database-and-API-License).

Firefox requires optional website content and browsing activity permissions for random stills and SponsorBlock. Revoking either in the Add-ons Manager disables both online features. Older Firefox versions without this permission prompt can still use the local options.

## Web protection

With built-in blocking enabled, your browser blocks matching third-party ads and trackers, including some diagnostic services. Minimal Web also hides recognizable ad slots and blocks specific ad scripts and banner files, including those hosted by the page itself. These rules run locally. Minimal Web does not collect a log of requests. Feed controls run only on X, YouTube and Facebook.

When you open the popup, Minimal Web uses temporary access to the current tab to suggest its domain. Only domains you choose to exclude are saved. The separate lists for ads and trackers and for cookie notices include subdomains. Both lists stay in local extension storage with your settings and filter data. Existing exclusions carry over to both lists.

Starting with version 0.9.1, Minimal Web leaves built-in blocking off by default on desktop so you can use a separate blocker. It starts on in mobile browsers and in version 0.9.0. When built-in blocking is off, Minimal Web downloads no filter lists. When it is on, automatic updates are enabled by default. About once a day while the browser is active, or when you select Check now, the extension downloads the same public domain list from raw.githubusercontent.com. GitHub receives your IP address and ordinary request information. The request includes no cookies, referrer, visited addresses or excluded sites. The extension can retry after a failed check. Turn off automatic updates under Web to use the last working copy offline.

[Filter data and license](docs/filters/LICENSE.txt)

## Local storage

Settings and optional X styles stay in the browser’s local extension storage. To prevent redirect loops, the extension can save a timestamp in the current tab’s session storage on YouTube and Facebook. Removing the extension clears its local settings. Closing the tab clears its session storage.

The extension has no analytics, ads, developer server or account. It does not send your browsing history, posts, settings or personal data to the developer. The websites still handle visits under their own privacy policies. CSS you enter can reference external URLs, so only use styles you trust.

[Report a problem on GitHub](https://github.com/zeulewan/minimal-web/issues). Reports are public. Remove private information before posting.
