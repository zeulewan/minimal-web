import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import applyFacebook from "../content-scripts/src/sites/facebook.js";

function page(t, html, url = "https://www.facebook.com/") {
  const dom = new JSDOM(html, { url });
  const redirects = [];
  const { document, sessionStorage } = dom.window;
  globalThis.document = document;
  globalThis.window = { sessionStorage };
  const navigate = path => {
    const target = new URL(path, dom.window.location.href);
    dom.reconfigure({ url: target.href });
    globalThis.window.location = {
      href: target.href,
      hostname: target.hostname,
      replace: value => redirects.push(value),
    };
  };
  navigate(url);
  t.after(() => {
    dom.window.close();
    delete globalThis.window;
    delete globalThis.document;
  });
  const hidden = id => {
    const element = document.getElementById(id);
    assert.ok(element, id + " still exists");
    for (let node = element; node; node = node.parentElement) {
      if (dom.window.getComputedStyle(node).display === "none") return true;
    }
    return false;
  };
  return { redirects, navigate, hidden };
}

const all = { facebookHome: "hide", facebookReels: "on", facebookSuggestions: "on", facebookStories: "on" };
const desktop = `
  <nav><a href="/marketplace/">Marketplace</a></nav>
  <main>
    <div data-pagelet="FeedComposer"><textarea id="draft">Unsent</textarea></div>
    <div data-focus-target="stories_tray" id="stories"></div>
    <div role="feed">
      <div role="article" id="post"><a href="/reel/123">Shared reel</a></div>
      <div data-pagelet="FeedUnit_2" id="clips"><section aria-label="Reels"></section></div>
      <div aria-posinset="3" id="suggested"><div aria-label="People you may know"></div></div>
    </div>
    <div role="dialog"><div role="article" id="chat"><section aria-label="Reels"></section></div></div>
    <aside role="complementary"><div role="article" id="contacts"></div></aside>
  </main>`;

test("Facebook feed switches independently restore posts and keep overlays and drafts", t => {
  const { hidden } = page(t, desktop);
  const draft = document.querySelector("textarea");
  applyFacebook(all);
  for (const id of ["post", "stories", "clips", "suggested"]) assert.ok(hidden(id), id);
  for (const id of ["draft", "chat", "contacts"]) assert.ok(!hidden(id), id);
  applyFacebook({ ...all, facebookHome: "default", facebookStories: "off" });
  assert.ok(!hidden("post") && !hidden("stories") && hidden("clips") && hidden("suggested"));
  applyFacebook({ facebookReels: "on" });
  assert.ok(hidden("clips") && !hidden("suggested") && !hidden("chat"));
  applyFacebook({ facebookSuggestions: "on" });
  assert.ok(!hidden("clips") && hidden("suggested"));
  applyFacebook({ extensionStatus: "off" });
  assert.ok(!hidden("suggested"));
  assert.equal(document.querySelector("textarea"), draft);
  assert.equal(draft.value, "Unsent");
  assert.equal(document.querySelector("#mt-style-facebook"), null);
});

test("Facebook hides unlabelled Create story links without hiding shared URLs or nearby controls", t => {
  const { hidden, navigate } = page(t, `
    <main>
      <div><a id="create" href="/stories/create/">Create story</a><button id="other">Post</button></div>
      <a id="absolute" href="https://www.facebook.com/stories/create/?source=feed">Create story</a>
      <button id="label" aria-label="Create story"></button>
      <a id="external" href="https://example.org/stories/create/">External</a>
      <a id="different" href="/stories/create/settings/">Other</a>
      <a id="view" href="/stories/123/">View story</a>
      <div role="feed">
        <div role="article" id="post"><a id="shared" href="/stories/create/" aria-label="Create story">Link</a></div>
        <div data-pagelet="FeedUnit_2"><a id="share" href="/stories/create/">Link</a></div>
      </div>
      <nav><a id="shortcut" href="/stories/create/">Shortcut</a></nav>
      <div role="dialog"><a id="dialog" href="/stories/create/">Create story</a></div>
      <div data-pagelet="FeedComposer"><a id="draft" href="/stories/create/">Continue draft</a></div>
    </main>`);
  applyFacebook({ facebookStories: "on" });
  for (const id of ["create", "absolute", "label"]) assert.ok(hidden(id), id);
  for (const id of ["other", "external", "different", "view", "post", "shared", "share", "shortcut", "dialog", "draft"]) {
    assert.ok(!hidden(id), id);
  }
  applyFacebook({ facebookStories: "off" });
  assert.ok(!hidden("create"));
  navigate("/stories/create/");
  applyFacebook({ facebookStories: "on" });
  assert.ok(!hidden("create"));
});

test("Facebook feed hiding adapts to late card insertion and skips composers", t => {
  const { hidden } = page(t, '<main><div role="feed"><div role="article" id="composer"><textarea>draft</textarea></div></div></main>');
  applyFacebook({ facebookHome: "hide" });
  const style = document.querySelector("#mt-style-facebook");
  const original = style.firstChild;
  document.querySelector('[role="feed"]').insertAdjacentHTML("beforeend", '<div data-virtualized id="late">Post</div>');
  assert.ok(hidden("late") && !hidden("composer"));
  applyFacebook({ facebookHome: "hide" });
  assert.equal(style.firstChild, original);
  applyFacebook({ ...all, facebookEnabled: "off" });
  assert.ok(!hidden("late"));
});

test("Facebook on mobile scopes rules to the active feed scroller", t => {
  const { hidden } = page(t, `
    <div data-type="vscroller">
      <div role="tablist"><button role="tab" aria-label="Feed, tab 1" aria-selected="true"></button></div>
      <div id="compose"><textarea>Draft</textarea></div>
      <div data-tracking-duration-id id="first"></div>
      <div data-tracking-duration-id id="second"><div aria-label="Suggested groups"></div></div>
      <div data-tracking-duration-id id="third"><div aria-label="Reels"></div></div>
      <div data-tracking-duration-id><a id="create" href="/stories/create/?entry=home">Create story</a></div>
      <div data-tracking-duration-id role="article"><a id="shared" href="/stories/create/">Shared story</a></div>
    </div>
    <div data-type="vscroller"><div id="group" data-tracking-duration-id>Opened group</div></div>`, "https://m.facebook.com/");
  applyFacebook(all);
  assert.ok(hidden("first") && hidden("second") && hidden("third"));
  assert.ok(!hidden("group") && !hidden("compose"));
  applyFacebook({ facebookStories: "on" });
  assert.ok(hidden("create") && !hidden("shared"));
  applyFacebook({ facebookReels: "on", facebookSuggestions: "on" });
  assert.ok(!hidden("create"));
  assert.ok(!hidden("first") && hidden("second") && hidden("third"));
  document.querySelector("button").setAttribute("aria-selected", "false");
  assert.ok(!hidden("third"));
});

test("Facebook changes only plain desktop Home and prevents repeated redirects", t => {
  const { redirects, navigate, hidden } = page(t, '<main><div role="article" id="post"></div></main>');
  for (const path of ["/groups/12/", "/messages/t/12", "/marketplace/", "/reel/12", "/story.php?id=1",
    "/user/posts/12", "/?story_fbid=12", "/search/", "/#conversation", "/feeds/friends", "/?filter=pages&sk=h_chr",
    "/?sk=h_chr", "/?sk=welcome", "https://www.facebook.com.example.org/"]) {
    navigate("https://www.facebook.com/");
    navigate(path);
    applyFacebook({ facebookHome: "friends" });
    applyFacebook({ facebookHome: "hide" });
    assert.ok(!hidden("post"), path);
  }
  assert.deepEqual(redirects, []);
  navigate("https://facebook.com/home.php");
  for (let n = 0; n < 5; n++) applyFacebook({ facebookHome: "friends" });
  assert.deepEqual(redirects, ["/?filter=friends&sk=h_chr"]);
  navigate("/?filter=friends&sk=h_chr");
  applyFacebook({ facebookHome: "friends" });
  navigate("/");
  applyFacebook({ facebookHome: "friends" });
  assert.equal(redirects.length, 1);
});

test("Facebook respects drafts and unavailable storage and supports a separate recent feed", t => {
  const { redirects } = page(t, '<main><textarea>draft</textarea></main>');
  applyFacebook({ facebookHome: "recent" });
  assert.equal(redirects.length, 0);
  document.querySelector("textarea").value = "";
  applyFacebook({ facebookHome: "recent" });
  assert.deepEqual(redirects, ["/?sk=h_chr"]);
  applyFacebook({ extensionStatus: "off" });
  Object.defineProperty(window, "sessionStorage", { get() { throw new Error("unavailable"); } });
  applyFacebook({ facebookHome: "recent" });
  assert.equal(redirects.length, 1);
});

test("Facebook mobile waits for a native navigation link and ignores links from posts", t => {
  const { redirects } = page(t, '<nav></nav><main><a href="/feeds/friends">Shared</a></main>', "https://m.facebook.com/");
  applyFacebook({ facebookHome: "friends" });
  assert.equal(redirects.length, 0);
  document.querySelector("nav").innerHTML = '<a href="/feeds/friends/">Friends</a>';
  applyFacebook({ facebookHome: "friends" });
  assert.deepEqual(redirects, ["/feeds/friends/"]);
});

test("sponsored control hides labeled feed cards without hiding posts that mention sponsorship", t => {
  const { hidden } = page(t, `<main>
    <div role="article" id="sponsored"><a aria-label="Sponsored">Ad</a></div>
    <div role="article" id="friend"><span>Sponsored</span></div>
    <div role="article" id="draft"><a aria-label="Sponsored">Ad</a><textarea>Draft</textarea></div>
    <div role="dialog"><div role="article" id="dialog"><a aria-label="Sponsored"></a></div></div>
  </main>`);
  applyFacebook({ facebookSponsored: "on" });
  assert.ok(hidden("sponsored"));
  for (const id of ["friend", "draft", "dialog"]) assert.ok(!hidden(id));
  applyFacebook({ facebookSponsored: "off" });
  assert.ok(!hidden("sponsored"));
});
