import { packageProtection } from "./scripts/package-protection.js";
import { matches } from "./sites.js";
import { safariManifest } from "./scripts/safari-manifest.js";
import { firefoxManifest, packageFirefoxConsent } from "./scripts/firefox-consent.js";
import { exec, execFile } from "child_process";
import { copy } from "fs-extra";
import { copyFile, readFile, readdir, rm, writeFile } from "fs/promises";
import { promisify } from "util";
import process from "process";
import readline from "readline";
import zipper from "zip-local";

const runCommand = (command) =>
  new Promise((resolve, reject) => {
    exec(command, (error, stdout, stderr) => {
      if (error) {
        console.error(stdout, stderr);
        reject(error);
      } else {
        resolve({ stdout, stderr });
      }
    });
  });

const canRenderSpinner =
  typeof process.stdout.clearLine === "function" &&
  typeof process.stdout.cursorTo === "function";

const startSpinner = (message) => {
  if (!canRenderSpinner) {
    console.log(message);
    return null;
  }

  let spinner = "\\";
  const frames = ["\\", "|", "/", "-"];

  return setInterval(() => {
    process.stdout.clearLine(0);
    process.stdout.cursorTo(0);
    spinner = frames[frames.indexOf(spinner) + 1] || frames[0];
    process.stdout.write(`${spinner}   ${message}`);
  }, 250);
};

const stopSpinner = (intervalId) => {
  if (intervalId) {
    clearInterval(intervalId);
  }

  if (canRenderSpinner) {
    process.stdout.clearLine(0);
    process.stdout.cursorTo(0);
  }
};

const manifest = {
  name: "Minimal Web",
  short_name: "Minimal Web",
  description: "Choose your feeds on X, YouTube and Facebook. Works alongside uBlock on desktop. Includes optional ad and tracker blocking.",
  version: "0.10.8",
  icons: {
    16: "images/MinimalWeb-16.png",
    32: "images/MinimalWeb-32.png",
    48: "images/MinimalWeb-48.png",
    128: "images/MinimalWeb-128.png",
  },
  permissions: ["storage", "alarms", "declarativeNetRequest", "activeTab"],
  options_ui: {
    page: "index.html",
    open_in_tab: true,
  },
};

// The web script is independent of feed customizations, never runs in
// subframes or local files, and needs no access to browser cookies.
const webScript = {
  run_at: "document_end",
  matches: ["http://*/*", "https://*/*"],
  js: ["dist/web.js"],
};

const MANIFEST_CHROME = {
  ...manifest,
  manifest_version: 3,
  minimum_chrome_version: "103",
  background: { service_worker: "background/worker.js" },
  content_scripts: [
    {
      run_at: "document_end",
      matches,
      js: ["dist/main.js"],
    },
    webScript,
  ],
  web_accessible_resources: [
    {
      resources: [
        "css/main.css",
        "fonts/inter-subset.woff2",
      ],
      matches: ["https://x.com/*"],
    },
  ],
  action: {
    default_icon: {
      16: "images/MinimalWeb-16.png",
      32: "images/MinimalWeb-32.png",
      48: "images/MinimalWeb-48.png",
    },
    default_title: manifest.name,
    default_popup: "index.html",
  },
};

const MANIFEST_FIREFOX = {
  ...manifest,
  manifest_version: 2,
  background: { scripts: ["background/dearrow.js", "background/protection.js", "background/sponsors.js"], persistent: false },
  browser_specific_settings: {
    gecko: {
      id: "{f718b762-bd7e-47d2-901f-e9057339c52a}",
      strict_min_version: "128.0",
      data_collection_permissions: {
        required: ["none"],
      },
    },
  },
  content_scripts: [
    {
      run_at: "document_idle",
      matches,
      js: ["dist/main.js"],
    },
    webScript,
  ],
  web_accessible_resources: [
    "css/main.css",
    "fonts/inter-subset.woff2",
  ],
  browser_action: {
    default_icon: {
      16: "images/MinimalWeb-16.png",
      32: "images/MinimalWeb-32.png",
      48: "images/MinimalWeb-48.png",
    },
    default_title: manifest.name,
    default_popup: "index.html",
  },
};

const runBuildScript = async (directory) => {
  const intervalId = startSpinner("Building popup and content scripts...");

  try {
    await runCommand(`cd ./${directory} && yarn install --frozen-lockfile --non-interactive && yarn build`);
  } catch (error) {
    console.error(`Error running build script for ${directory}: ${error}`);
    throw error;
  } finally {
    stopSpinner(intervalId);
  }
};

const bundle = async (manifest, bundleDirectory) => {
  await rm(bundleDirectory, { recursive: true, force: true });
  console.log(`🧹  Cleaned up \`${bundleDirectory}\` directory.`);

  await copy("popup/out", `${bundleDirectory}`);
  console.log("🚗  Moved export to bundle.");

  await copy("content-scripts/dist", `${bundleDirectory}/dist`);
  console.log("🚗  Moved content_scripts to bundle.");

  await copyFile("LICENSE", `${bundleDirectory}/LICENSE`);
  await copy("background/sponsors.js", `${bundleDirectory}/background/sponsors.js`);
  await copy("background/dearrow.js", `${bundleDirectory}/background/dearrow.js`);
  if (bundleDirectory === "bundle/firefox") await packageFirefoxConsent(bundleDirectory);
  await packageProtection(bundleDirectory, manifest);
  await copy("data/dearrow", `${bundleDirectory}/data/dearrow`);

  await copy("css", `${bundleDirectory}/css`);
  console.log("🚗  Moved css to bundle.");

  await copy("fonts", `${bundleDirectory}/fonts`);
  console.log("🚗  Moved fonts to bundle.");

  await copy("images", `${bundleDirectory}/images`);
  console.log("🚗  Moved images to bundle.");

  await writeFile(
    `${bundleDirectory}/manifest.json`,
    Buffer.from(JSON.stringify(manifest, null, 2)),
    "utf8"
  );

  console.log(`📦  Bundled \`${bundleDirectory}\`.`);

  zipper.sync
    .zip(`./${bundleDirectory}`)
    .compress()
    .save(`./bundle/${bundleDirectory.replace("bundle/", "")}.zip`);

  console.log(
    `🧬  Zipped \`${bundleDirectory}\` to \`bundle/${bundleDirectory.replace(
      "bundle/",
      ""
    )}.zip\`.`
  );
};

const bundleFirefox = () => bundle(firefoxManifest(MANIFEST_FIREFOX), "bundle/firefox");
const bundleAll = async () => {
  await bundle(MANIFEST_CHROME, "bundle/chrome");
  await bundleFirefox();
};

const SAFARI_APP_ID = "com.zeulewan.minimal-web";
const SAFARI_SOURCE = "bundle/safari-web-extension";
const SAFARI_APP = `bundle/safari/${manifest.name}`;
const SAFARI_PROJECT = `${SAFARI_APP}/${manifest.name}.xcodeproj`;
const SAFARI_SHARED = `${SAFARI_APP}/Shared (App)`;

// Xcode 27 writes project.xcproj. Earlier releases use project.pbxproj.
// Apply the same bundle version to both apps and their embedded extensions.
const configureSafariProject = async () => {
  const { buildNumber } = JSON.parse(await readFile("safari-version.json", "utf8"));
  if (!Number.isInteger(buildNumber) || buildNumber < 1) {
    throw new Error("Invalid Safari build number in safari-version.json");
  }
  const files = await readdir(SAFARI_PROJECT);
  const filename = files.find(file => file === "project.xcproj" || file === "project.pbxproj");
  if (!filename) throw new Error(`Unrecognized Xcode project in ${SAFARI_PROJECT}`);

  const path = `${SAFARI_PROJECT}/${filename}`;
  let project = await readFile(path, "utf8");
  for (const [key, value] of Object.entries({
    MARKETING_VERSION: manifest.version,
    CURRENT_PROJECT_VERSION: buildNumber,
  })) {
    const setting = new RegExp(`(\\b${key}"?\\s*[:=]\\s*"?)[\\d.]+`, "g");
    if (!setting.test(project)) throw new Error(`Missing ${key} in ${path}`);
    project = project.replace(setting, (_, prefix) => prefix + value);
  }

  // Keep both Mac targets on a WebKit with requestDomains support.
  project = project.replace(/(\bMACOSX_DEPLOYMENT_TARGET"?\s*[:=]\s*"?)12\.0/g, (_, key) => key + "14.0");

  // Some older converters derive the last ID component from the display name.
  const swiftPath = `${SAFARI_SHARED}/ViewController.swift`;
  let swift = await readFile(swiftPath, "utf8");
  const generatedID = swift.match(/extensionBundleIdentifier\s*=\s*"([\w.-]+)\.Extension"/)?.[1];
  if (generatedID && generatedID !== SAFARI_APP_ID) {
    project = project.replaceAll(generatedID, SAFARI_APP_ID);
    swift = swift.replaceAll(generatedID, SAFARI_APP_ID);
  }
  const extensionID = `${SAFARI_APP_ID}.Extension`;
  if (!project.includes(extensionID) || !swift.includes(extensionID)) {
    throw new Error(`Safari app and extension must both reference ${extensionID}`);
  }
  await writeFile(path, project);
  await writeFile(swiftPath, swift.replace("scrollView.isScrollEnabled = false", "scrollView.isScrollEnabled = true"));
};

const configureSafariGuide = async () => {
  const resources = `${SAFARI_SHARED}/Resources`;
  const html = `${resources}/Base.lproj/Main.html`;
  const sites = "x.com, youtube.com or facebook.com";
  const icons = `${SAFARI_SHARED}/Assets.xcassets/AppIcon.appiconset`;
  const catalog = JSON.parse(await readFile(`${icons}/Contents.json`, "utf8"));
  for (const entry of catalog.images.filter(icon => icon.filename)) {
    const path = `${icons}/${entry.filename}`;
    if (entry.idiom === "mac") {
      const pixels = parseInt(entry.size, 10) * parseInt(entry.scale, 10);
      await promisify(execFile)("sips", ["-Z", String(pixels), "assets/branding/MinimalWeb-1024.png", "--out", path]);
    } else if (entry.size === "1024x1024") {
      await copyFile("assets/branding/MinimalWeb-1024.png", path);
    }
  }
  await copyFile("images/MinimalWeb-128.png", `${resources}/Icon.png`);
  const page = (await readFile(html, "utf8"))
    .replace(/<img [^>]*Icon[.]png[^>]*>/, `<h1>${manifest.name}</h1>`)
    .replace(", user-scalable=no", "")
    .replace(/<p class="platform-ios">.*?<\/p>/, `<section class="platform-ios">
      <p>Hide cookie notices and block ads and trackers. Choose your feeds on X, YouTube and Facebook.</p>
      <p><strong>1. Enable the extension</strong><br>Go to Settings → Apps → Safari → Extensions → ${manifest.name}. Turn on Allow Extension.</p>
      <p><strong>2. Choose your sites</strong><br>Allow access to All Websites to hide cookie notices across Safari. You can also choose individual sites.</p>
      <p><strong>3. Open ${manifest.name}</strong><br>In Safari’s page menu, open Web. Exclude a site from ads and trackers or cookie hiding separately. Reload after changing ad blocking.</p>
    </section>`)
    .replace("</body>", `<p class="platform-mac">Open ${manifest.name} in Safari’s toolbar. On Mac, leave built-in blocking off under Web when you use a separate blocker. Allow access to ${sites} to adjust your feeds.</p>\n</body>`);
  await writeFile(html, page);
  const css = `${resources}/Style.css`;
  await writeFile(css, (await readFile(css, "utf8")) + `
body { height: auto; min-height: 100%; margin: 0 auto; max-width: 25rem;
  padding: 24px; box-sizing: border-box; gap: 12px; line-height: 1.45; }
p { margin: 0; }
h1 { font: 750 34px -apple-system, sans-serif; color: #1453dc; letter-spacing: -.045em; margin: 0; }
@media (prefers-color-scheme: dark) { h1 { color: #9bbcff; } }
section p { margin: 16px 0; }
body.platform-mac { gap: 8px; }
`);
};

const bundleSafari = async () => {
  await bundle(safariManifest(MANIFEST_FIREFOX), SAFARI_SOURCE);
  const intervalId = startSpinner("Generating iOS and macOS Safari projects...");
  try {
    const { stdout, stderr } = await promisify(execFile)("xcrun", [
      "safari-web-extension-converter", SAFARI_SOURCE,
      "--project-location", "bundle/safari", "--app-name", manifest.name,
      "--bundle-identifier", SAFARI_APP_ID, "--swift", "--copy-resources",
      "--no-open", "--no-prompt", "--force",
    ]);
    if (stdout) console.log(stdout.trimEnd());
    if (stderr) console.warn(stderr.trimEnd());
    await configureSafariProject();
    await configureSafariGuide();
  } finally {
    stopSpinner(intervalId);
  }
};

const bundleActions = {
  all: bundleAll,
  chrome: async () => bundle(MANIFEST_CHROME, "bundle/chrome"),
  firefox: bundleFirefox,
  safari: bundleSafari,
};

const promptForBrowser = async () => {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(
      "Which browser would you like to bundle for? [All / Chrome / Firefox / Safari] ",
      (browser) => {
        rl.close();
        resolve(browser);
      }
    );
  });
};

const normalizeBrowserTarget = (browser) => browser?.trim().toLowerCase();

const run = async () => {
  const arg = process.argv[2] === "--browser" ? process.argv[3] : process.argv[2];
  if (process.argv[2] === "--browser" && !arg) throw new Error("--browser requires a value");
  if (process.argv.length > (process.argv[2] === "--browser" ? 4 : 3)) throw new Error("Unexpected build arguments");
  const browser = normalizeBrowserTarget(arg || (process.stdin.isTTY ? await promptForBrowser() : "all")) || "all";
  const action = bundleActions[browser];
  if (!Object.hasOwn(bundleActions, browser)) throw new Error(`Unknown bundle target ${browser}. Use all, chrome, firefox, safari.`);
  // Compile once for all targets; failed builds preserve the last packaged output.
  await runBuildScript("popup");
  await runBuildScript("content-scripts");
  await action();
};

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
