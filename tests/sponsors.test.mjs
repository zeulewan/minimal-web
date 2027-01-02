import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { webcrypto } from "node:crypto";

const script = readFileSync(new URL("../background/sponsors.js", import.meta.url), "utf8");
const id = "RFiBL9orHPo";
const sender = { id: "own", url: "https://m.youtube.com/watch?v=" + id };
const segment = { category: "sponsor", actionType: "skip", segment: [5, 10], videoDuration: 60 };
function worker({ consent, data, response, failure, values = {} } = {}) {
  let receive;
  const requests = [];
  const prefs = { youtubeSponsorBlock: "on", ...values };
  const browser = {
    runtime: { id: "own", getURL: () => consent === undefined ? "safari-web-extension://own/" : "moz-extension://own/",
      onMessage: { addListener(fn) { receive = fn; } } },
    storage: { local: { get: async () => ({ ...prefs }) } },
    permissions: { getAll: async () => ({ data_collection: consent }) },
  };
  runInNewContext(script, { browser, URL, crypto: webcrypto, TextDecoder, TextEncoder, AbortSignal,
    async fetch(url, opts) {
      requests.push([url, opts]);
      if (failure) throw new Error("offline");
      return response || Response.json(data ?? [{ videoID: id, segments: [segment] }]);
    } });
  const send = (source = sender, videoId = id) => new Promise(resolve => {
    receive({ type: "minimal-web:sponsors", videoId }, source, parts => resolve(structuredClone(parts)));
  });
  return { send, requests, receive, prefs };
}

test("SponsorBlock sends only the recommended four-character bucket and no credentials", async () => {
  const w = worker();
  const results = await Promise.all([w.send(), w.send()]);
  assert.deepEqual(results, [[[5, 10, 60]], [[5, 10, 60]]]);
  assert.equal(w.requests.length, 1);
  const [[url, options]] = w.requests;
  assert.equal(url, "https://sponsor.ajay.app/api/skipSegments/0a2d?category=sponsor&actionType=skip");
  assert.equal(options.credentials, "omit");
  assert.equal(options.referrerPolicy, "no-referrer");
  assert.equal(options.redirect, "error");
  assert.equal(options.cache, "no-store");
});

test("No requests without an enabled setting and the Firefox consent where required", async () => {
  for (const opts of [{values:{youtubeSponsorBlock:undefined}}, {values:{youtubeSponsorBlock:"off"}},
    {values:{youtubeEnabled:"off"}}, {values:{extensionStatus:"off"}}, {consent:[]}, {consent:["browsingActivity"]}]) {
    const w = worker(opts);
    assert.deepEqual(await w.send(), []);
    assert.equal(w.requests.length, 0);
  }
  assert.deepEqual(await worker({consent:["websiteContent","browsingActivity"]}).send(), [[5,10,60]]);
});

test("Only accept watch requests from this extension on a supported YouTube page", async () => {
  const w = worker();
  for (const source of [{}, {...sender, id:"other"}, {url:"https://x.com/watch?v="+id},
    {url:"https://youtube.com.example.org/watch?v="+id}, {url:sender.url.replace("https:", "http:")},
    {url:"https://www.youtube.com/feed/subscriptions"}, {url:"https://m.youtube.com/watch?v=abcdefghijk"}]) {
    assert.deepEqual(await w.send(source), []);
  }
  assert.deepEqual(await w.send(sender, "short"), []);
  assert.equal(w.receive({type:"minimal-web:dearrow"},sender,assert.fail),undefined);
  assert.equal(w.requests.length, 0);
});

test("Return only bounded sponsor times for the current video and fail open for unusable responses", async () => {
  const data = [{videoID:"another1234",segments:[segment]}, {videoID:id,segments:[
    null, {...segment,category:"intro"}, {...segment,actionType:"mute"}, {...segment,segment:[8,3]},
    {...segment,segment:[null,1]}, {...segment,videoDuration:-1}, {...segment,segment:["x",8]}, segment,
  ]}];
  assert.deepEqual(await worker({data}).send(),[[5,10,60]]);
  for(const options of [{failure:true},{response:new Response("x",{status:404})}, {response:new Response("{")},
    {response:new Response("x".repeat(525000))},{data:{}},{data:[{videoID:id,segments:"bad"}]}]) {
    assert.deepEqual(await worker(options).send(),[]);
  }
});
