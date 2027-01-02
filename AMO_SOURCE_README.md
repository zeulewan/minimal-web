# Mozilla source and build instructions

This source builds version 0.10.8 of the listed Firefox extension with Gecko ID `{f718b762-bd7e-47d2-901f-e9057339c52a}`. The seven former YouTube layout preferences are ignored.

## Reproduce the Firefox package

Use Node.js 22.13 or later in the 22.x series, or Node.js 24 or 26, with Yarn Classic 1.22.22. The local build uses macOS arm64 and Node.js 26.0.0. Run these commands from the extracted archive root.

```sh
yarn install --frozen-lockfile --non-interactive
yarn build:firefox
yarn test
yarn scan:build
npx --yes web-ext@10.10.0 lint --source-dir bundle/firefox
```

The build installs locked dependencies in the popup and content-script directories. ESLint checks the popup. esbuild compiles the React interface and CodeMirror editor, PostCSS generates the Tailwind stylesheet, and Rollup builds the content script. The package is `bundle/firefox.zip`. Compare extracted files because archive timestamps can vary. Building requires no account or API keys.

The minimum Firefox version is 128 for third-party matching in declarativeNetRequest. Older releases ignore the data-collection manifest declaration introduced in Firefox 140 and Android 142. On versions without Firefox’s built-in consent support, random video stills and SponsorBlock are unavailable. All other thumbnail and title modes continue to work locally. The validator also reports two assignments to innerHTML in the bundled React DOM runtime. The extension applies user CSS via a style element’s textContent. It loads its executable code from the installed package.

## Review

On mobile, sign in to x.com/home. Only Following should appear. Disable Enable on X to restore the navigation, feed tabs and Post button.

On desktop, open x.com/home while signed in. The default preferences select Following and hide For you while retaining pinned lists. Toggle the main switch and check that X returns without a reload. Change a navigation link, reopen settings, and verify persistence. The settings page also works while signed out.

Open YouTube and Facebook. Check each site switch. On YouTube, disabling the site restores all layout elements. For accounts with those feeds available, Home should open Subscriptions and Friends respectively. Verify ordinary searches and regular watch links are preserved. Shorts links should open Subscriptions and channel Shorts tabs should open Videos. Each site has an independent switch. A timestamp in per-tab session storage prevents redirect loops.

The optional diagnostic in `diagnostics/scan-x.js` counts matches on a page. It is separate from the distributed extension. [Privacy details](PRIVACY.md).

## Web protection

The packaged list comes from `docs/filters/v1.json`. A regular build always uses this file and requires no live filter downloads. See [filter sources and licensing](docs/filters/LICENSE.txt). The separate [daily workflow](.github/workflows/filters.yml) runs `node scripts/refresh-filters.mjs` to extract whole domains from EasyList and EasyPrivacy. Public suffixes, shared services and global host exceptions are excluded. The result omits upstream scriptlets, cosmetic filters and path- or site-specific exceptions.

Since 0.9.1, Minimal Web leaves network blocking off by default on desktop, clears old 0.9.0 rules and downloads no filter data until the user opts in. Android starts with blocking enabled. When enabled, the extension installs dynamic block rules locally, grouped by 500 hosts, and packaged third-party URL patterns. A small set of filename and resource type rules also blocks same-site ad scripts and ad banner files. It never blocks top-level navigation. The only allow rules correspond to sites excluded by the user. The alarm checks whether 24 hours have passed since the last successful download. The public GitHub request contains no browsing data and retrieves only versioned JSON. No remote code, arbitrary rule conditions or user-defined download URL are supported. See `background/protection.js` and `background/filter-rules.js`.

Open **Web**. Enable built-in blocking if necessary. With both category switches on, a third-party script from ad.doubleclick.net or pixel.wp.com should be blocked. Tap **Exclude** beside **Ads and trackers** and reload. Tap **Include** and reload to re-enable blocking. Turn automatic updates off, use **Check now**, and verify the date. Repeat offline to verify that the current lists stay in use. The temporary activeTab permission lets the popup show the current host. The YouTube layout always hides dedicated ad cards while enabled. Facebook has a separate switch for labeled sponsored feed items.

## Publish an update

Keep the Gecko ID above. Bump the version, test both browser packages, and archive the exact source commit with `git archive --format=zip`. In Mozilla Developer Hub choose the existing listing and **On this site**. Supply the Firefox package, matching sources and reviewer instructions. Verify the public version and signed download after submission.

## Optional YouTube controls

Choose Clean to simplify capitalization and punctuation locally. DeArrow uses the packaged title index in `data/dearrow`. Its source, changes and license are in [the data notice](data/dearrow/LICENSE.txt). The DeArrow script only reads the packaged title files. No API key, remote script or third-party service is required for titles. Random video stills request an image for a visible video from YouTube's image host. Thumbnails default to Hidden and titles to Original. On desktop, playback speed defaults to the player setting and can be set up to 4×. On mobile the player controls speed.

**Skip sponsored segments** starts off. Enable it with Firefox consent to test a YouTube watch page with a reported sponsor. The background script requests segment data from sponsor.ajay.app using the first four hexadecimal digits of a SHA-256 video ID hash, then matches the full ID locally. Verify the Undo button after a skip. Disable the setting or revoke either data permission to stop future requests. No segment data is saved. See [privacy and attribution](PRIVACY.md).

Firefox 140+ on desktop and 142+ on Android support the optional website content and browsing activity permissions. Test **Allow random stills** with both consent outcomes. Consent alone leaves the current thumbnail mode unchanged. Select **Random video still** to request an image from i.ytimg.com using a video ID. Revoking either permission restores original thumbnails. See `firefox/` for the controls and checks and `scripts/firefox-consent.js` for the Firefox-specific Rollup entry point.

The independent top-level script in `dist/web.js` runs on HTTP and HTTPS pages to hide recognized cookie notices and, when ad blocking is enabled, ad slots. It checks local elements and dialog text without sending data or clicking consent controls. Feed scripts remain restricted to specific origins. On www.theguardian.com, verify that the cookie notice disappears and scrolling works. In Web, tap **Exclude** beside **Cookie notices** to restore it without changing network rules.
