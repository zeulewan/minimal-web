# Install Minimal Web

## Web protection

From 0.9.1, desktop browsers leave ad and tracker blocking to your usual blocker, such as uBlock. Minimal Web still adjusts your feeds. If you already use a blocker, leave **Minimal Web → Web → Built-in ad and tracker blocking** off. No filter downloads run while it is off.

On iPhone, iPad and Android, the built-in blocker starts on. Version 0.9.0 also starts on everywhere. When enabled, it uses the bundled list and checks for new lists about once a day while running. **Check now** also works with automatic updates turned off.

Open **Web** and tap **Exclude** beside **Ads and trackers** or **Cookie notices**. Each button applies independently to the displayed domain and its subdomains. Tap **Include** to undo it. Reload after changing ad or tracker blocking. Existing exclusions from 0.10.7 carry over to both lists. **Manage exclusions** lets you enter a domain or remove an existing exception. The separate X, YouTube and Facebook layout controls stay in effect. Direct visits, some first-party ads and video ads can still get through.

This build targets Chrome 103+, Firefox 128+, iOS or iPadOS 17+ and macOS 14+. Your browser may prompt for permission to block requests when you update.

## Cookie notices

Minimal Web looks for cookie notices on every website you allow, including The Guardian. Hiding a notice leaves your consent choices unchanged. If a page stays locked or you need to change a consent choice, select **Web → Cookie notices → Exclude** and reload. Some custom prompts may still appear.

## Firefox

[Install from Mozilla](https://addons.mozilla.org/firefox/addon/minimal-web-extension/) on desktop or Android. If you already use this extension, update it in place and approve the added sites when prompted. Avoid uninstalling first, as that can erase your preferences.

## Safari for iPhone and iPad

Install [TestFlight](https://apps.apple.com/app/testflight/id899247664). Open your private invitation on the device, or use the [public beta link](https://testflight.apple.com/join/fkRertze) once Apple approves external testing. Tap Install, then open Settings → Apps → Safari → Extensions → Minimal Web. Turn it on. For cookie notices and ad hiding across sites, allow access to **All Websites**. You can also allow access site by site. The extension works in Safari. It leaves the native apps unchanged.

For X in beta 0.10.8, allow Minimal Web on x.com and sign in to [X Home](https://x.com/home) in Safari. You’ll see Following without feed tabs, navigation or the Post button. Swiping or reaching the end of a video won’t start a recommendation. You can still pause, seek, replay the clip or return to Following. To restore the full site, turn off **Minimal Web → X → Enable on X**.

For YouTube, allow access to both youtube.com and m.youtube.com if Safari lists them separately. Sign in to YouTube in Safari for Subscriptions. While enabled, Minimal Web hides Home, Shorts, the channel row, recommendations, the logo and ad cards. Shorts links open Subscriptions. Channel Shorts tabs go to Videos. Thumbnails start hidden. Use Search at the top and Subscriptions or You at the bottom.

Open **Minimal Web → YouTube** in the Safari page menu to change thumbnails or titles. **Skip sponsored segments** uses [SponsorBlock](PRIVACY.md#youtube-settings-and-credits) and starts on unless you saved an off preference. Tap **Undo** to replay a skipped sponsor. YouTube video ads can still play. On mobile, use YouTube’s own playback speed control. Minimal Web’s speed setting is desktop only.

## Safari for Mac

[Download the notarized Mac app](https://github.com/zeulewan/minimal-web/releases/download/v0.9.1/minimal-web-0.9.1-macos.zip). Unzip it, move Minimal Web into Applications, and open it. Choose Safari → Settings → Extensions, enable Minimal Web, and grant access on the sites you use.

## Chrome or Edge

1. [Download the Chrome package](https://github.com/zeulewan/minimal-web/releases/download/v0.9.1/minimal-web-0.9.1-chrome.zip) and extract it into a folder you can keep.
2. Open `chrome://extensions` or `edge://extensions` on desktop. Enable Developer mode.
3. Choose **Load unpacked** and select the extracted folder containing `manifest.json`. Refresh any open tabs for the supported sites.

For a manual update, replace the files in the same folder and click Reload on the extension card.

## Build from source

Use Node.js 22.13+ and Yarn Classic 1.22.22.

```sh
yarn install --frozen-lockfile
yarn build:all
yarn test
```

Use `bundle/chrome` for an unpacked Chrome or Edge installation. Use a separate Firefox test profile for temporary builds so your regular settings stay intact.

## Firefox development

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose Load Temporary Add-on.
3. Select `bundle/firefox/manifest.json`.

Temporary installations are removed when Firefox restarts. Public store
packages are signed by Mozilla. A local build is unsigned.

## Safari development

On macOS with Xcode, run `yarn build:safari`, then open
`bundle/safari/Minimal Web/Minimal Web.xcodeproj` and run the app.
See Apple's [Safari extension development instructions](https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension).
