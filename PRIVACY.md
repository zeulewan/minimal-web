# Privacy

Minimal Web runs on X, YouTube and Facebook in the browser. It reads the current page’s address and layout to identify feeds and controls, then hides elements or opens the feed you chose. It can tell the settings popup which supported site is active. These checks run on your device.

Settings and optional X styles stay in the browser’s local extension storage. To prevent redirect loops, the extension can save a timestamp in the current tab’s session storage on YouTube and Facebook. Removing the extension clears its local settings. Closing the tab clears its session storage.

The extension has no analytics, ads, developer server or account. It does not send your browsing history, posts, settings or personal data to the developer. The websites still handle visits under their own privacy policies. CSS you enter can reference external URLs, so only use styles you trust.

[Report a problem on GitHub](https://github.com/zeulewan/minimal-web/issues). Reports are public. Remove private information before posting.
