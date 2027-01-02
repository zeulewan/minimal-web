import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { rollup } from "rollup";

const lists = JSON.parse(readFileSync(new URL("../docs/filters/v1.json", import.meta.url)));
const newer = { ...lists, version: lists.version + 1, ads: [...lists.ads.slice(1), "zzz.ads.example"].sort() };
let worker;
before(async () => {
  const build = await rollup({ input: "background/protection.js" });
  worker = (await build.generate({ format: "iife" })).output[0].code;
  await build.close();
});
const tick = () => new Promise(resolve => setImmediate(resolve));

function mock(overrides = {}, webkit = false, quota = 30000, navigator = { userAgent: "Android" }) {
  const state = { ...overrides }, jobs = {}, requests = [];
  const local = {
    get: async keys => Object.fromEntries([keys].flat().filter(k => k in state).map(k => [k, state[k]])),
    async set(changes) {
      if (env.full && changes.filterCache) throw Error("Quota");
      Object.assign(state, changes);
    },
  };
  const event = key => ({ addListener: fn => { jobs[key] = fn; } });
  const api = {
    runtime: { id: "test", getURL: file => "moz-extension://id/" + file, getManifest: () => ({ version: "0.9.0" }),
      onStartup: event("start"), onInstalled: event("install"), onMessage: event("message") },
    storage: { local, onChanged: event("changed") },
    alarms: {
      clear: async () => { env.alarm = undefined; },
      onAlarm: event("alarm"), get: async () => env.alarm,
      async create(name, opts) { env.alarm = { name, ...opts }; },
    },
    declarativeNetRequest: {
      MAX_NUMBER_OF_DYNAMIC_AND_SESSION_RULES: quota,
      getDynamicRules: async () => env.rules,
      async updateDynamicRules({ removeRuleIds, addRules }) {
        if (env.reject) throw Error("Browser refused rules");
        assert.equal(removeRuleIds.length, env.rules.length);
        env.rules = addRules;
      },
    },
  };
  const env = {
    state, jobs, requests, rules: [], result: lists, now: Date.now(),
    message(type = "protection-status", values = {}) {
      return new Promise(resolve => {
        assert.equal(jobs.message({ type: "minimal-web:" + type, ...values },
          { id: "test", url: api.runtime.getURL("index.html") }, resolve), true);
      });
    },
    async settle() {
      for (let i = 0; i < 30; i++) {
        await tick();
        if (!(await this.message()).updating) return;
      }
      throw Error("Request didn't finish");
    },
    async change(changes) {
      Object.assign(state, changes);
      jobs.changed(changes, "local");
      await this.settle();
    },
  };
  runInNewContext(worker, { browser: api, console, AbortSignal, TextDecoder, navigator,
    Date: class extends Date { static now() { return env.now; } },
    baseline: { webkit, updatedAt: lists.version, ads: lists.ads.length, trackers: lists.trackers.length },
    async fetch(url, options) {
      if (url === api.runtime.getURL("filters/v1.json")) return { ok: true, json: async () => lists };
      requests.push({ url, options });
      return typeof env.result === "function" ? env.result() : Response.json(env.result);
    },
  });
  return env;
}
const hosts = env => env.rules.flatMap(r => Array.from(r.condition.requestDomains ?? []));

test("first use, alarm, daily expiry, persisted update, retry delay and offline fallback", async () => {
  const env = mock();
  await env.settle();
  assert.ok(hosts(env).includes(lists.ads[0]));
  assert.equal(env.alarm.periodInMinutes, 60);
  assert.equal(env.requests.length, 1);
  const [{ url, options }] = env.requests;
  assert.equal(url, "https://raw.githubusercontent.com/zeulewan/minimal-web/main/docs/filters/v1.json");
  assert.equal(options.credentials, "omit");
  assert.equal(options.redirect, "error");
  assert.equal(options.referrerPolicy, "no-referrer");
  env.result = newer;
  env.now += 23 * 3600000;
  env.jobs.alarm(env.alarm);
  await env.settle();
  assert.equal(env.requests.length, 1);
  env.now += 3600000;
  env.jobs.alarm(env.alarm);
  await env.settle();
  assert.equal(env.requests.length, 2);
  assert.ok(!hosts(env).includes(lists.ads[0]));
  assert.ok(hosts(env).includes("zzz.ads.example"));
  const previous = env.state.filterState.checkedAt;
  env.rules = [];
  env.jobs.start();
  await env.settle();
  assert.ok(hosts(env).includes("zzz.ads.example"));
  env.result = () => { throw Error("Offline"); };
  env.now += 86400000;
  env.jobs.alarm(env.alarm);
  await env.settle();
  assert.ok((await env.message()).error);
  assert.equal(env.state.filterState.checkedAt, previous);
  assert.equal(env.requests.length, 3);
  assert.ok(hosts(env).includes("zzz.ads.example"));
});

test("cookie exclusions persist without network filtering and apply when blocking resumes", async () => {
  const env = mock({ builtInProtection: "off", autoUpdateFilters: "off" });
  await env.settle();
  const host = "www.theguardian.com";
  const update = paused => env.message("pause-site", { host, paused });
  assert.deepEqual([...(await update(true)).pausedSites], [host]);
  assert.equal(env.requests.length, 0);
  assert.equal(env.alarm, undefined);
  assert.equal(env.rules.length, 0);
  await env.change({ builtInProtection: "on" });
  assert.ok(env.rules.some(r => r.action.type === "allowAllRequests" && r.condition.urlFilter === "||" + host + "^"));
  await env.change({ extensionStatus: "off" });
  assert.deepEqual([...(await update(false)).pausedSites], []);
  await env.change({ extensionStatus: "on" });
  assert.ok(env.rules.length > 0);
  assert.ok(!env.rules.some(r => r.action.type === "allowAllRequests"));
});

test("disable automatic checks, manual refresh, pause/resume and master switch", async () => {
  const env = mock({ autoUpdateFilters: "off" });
  await env.settle();
  assert.equal(env.requests.length, 0);
  assert.ok((await env.message("pause-site", { host: "*", paused: true })).error);
  await env.message("pause-site", { host: "news.example", paused: true });
  assert.equal(env.rules.at(-1).action.type, "allowAllRequests");
  env.result = newer;
  assert.equal((await env.message("update-filters")).updatedAt, newer.version);
  assert.equal(env.rules.at(-1).condition.urlFilter, "||news.example^");
  await env.change({ extensionStatus: "off" });
  assert.equal(env.rules.length, 0);
  await env.change({ extensionStatus: "on", blockTrackers: "off" });
  assert.ok(hosts(env).includes("zzz.ads.example"));
  assert.ok(!hosts(env).includes("google-analytics.com"));
  await env.message("pause-site", { host: "news.example", paused: false });
  assert.ok(env.rules.every(rule => rule.action.type === "block"));
  assert.equal(env.requests.length, 1);
  for (const sender of [{ id: "test", url: "https://www.youtube.com/" }, { id: "another", url: "moz-extension://id/" }]) {
    assert.equal(env.jobs.message({ type: "minimal-web:update-filters" }, sender, assert.fail), undefined);
  }
});

test("rollback protects current rules on invalid network data, rule failure and quota failure", async () => {
  const env = mock({ autoUpdateFilters: "off" });
  await env.settle();
  for (const result of [{ ...newer, ads: [] }, { ...lists, version: lists.version - 1 },
    () => new Response("x".repeat(4000001)), () => new Response("error", { status: 503 }), newer, newer]) {
    env.result = result;
    env.full = env.requests.length === 4;
    env.reject = env.requests.length === 5;
    const status = await env.message("update-filters");
    assert.ok(status.error);
    assert.equal(status.updatedAt, lists.version);
    assert.equal(status.checkedAt, 0);
    assert.ok(!hosts(env).includes("zzz.ads.example"));
    assert.ok(hosts(env).includes(lists.ads[0]));
  }
});

test("a slow download cannot override newer preferences, pauses or master disable", async () => {
  const env = mock();
  const waiting = Promise.withResolvers();
  env.result = () => waiting.promise;
  await tick();
  assert.ok((await env.message()).updating);
  const result = env.message("update-filters");
  await env.message("pause-site", { host: "news.example", paused: true });
  env.state.blockAds = "off";
  env.jobs.changed({ blockAds: {} }, "local");
  await tick();
  assert.ok(!hosts(env).includes(lists.ads[0]));
  waiting.resolve(Response.json(newer));
  assert.equal((await result).updatedAt, newer.version);
  assert.equal(env.rules.at(-1).condition.urlFilter, "||news.example^");
  assert.ok(!hosts(env).includes("zzz.ads.example"));
  assert.equal(env.requests.length, 1);
});

test("Safari checks capabilities before submitting grouped rules and anchors the domains", async () => {
  const old = mock({}, true, 0);
  assert.equal((await old.message()).available, false);
  assert.equal(old.rules.length, 0);
  assert.equal(old.requests.length, 0);
  const current = mock({ autoUpdateFilters: "off" }, true);
  await current.settle();
  assert.equal(current.rules[0].condition.requestDomains[0], lists.ads[0] + "^");
});

test("a damaged local list cannot prevent disabling protection or recovering from the package", async () => {
  const env = mock({ autoUpdateFilters: "off" });
  await env.settle();
  env.result = newer;
  await env.message("update-filters");
  env.state.filterCache.ads = [];
  await env.change({ extensionStatus: "off" });
  assert.equal(env.rules.length, 0);
  await env.change({ extensionStatus: "on" });
  assert.ok(hosts(env).includes(lists.ads[0]));
  assert.equal((await env.message("update-filters")).updatedAt, newer.version);
  assert.ok(hosts(env).includes("zzz.ads.example"));
});

test("desktop leaves uBlock alone, removes legacy rules and the alarm, and never downloads by default", async () => {
  const desktop = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 0 };
  const env = mock({}, false, 5000, desktop);
  await env.settle();
  assert.equal(env.rules.length, 0);
  assert.equal(env.alarm, undefined);
  assert.equal(env.requests.length, 0);
  await env.message("update-filters");
  assert.equal(env.requests.length, 0);
  env.state.filterState = { updatedAt: lists.version, count: 1, signature: "0.9.0", pausedSites: ["news.example"] };
  env.rules = [{ id: 1 }];
  env.alarm = { name: "minimal-web:filters" };
  env.jobs.install();
  await env.settle();
  assert.equal(env.rules.length, 0);
  assert.equal(env.alarm, undefined);
  assert.equal(env.requests.length, 0);
  await env.change({ builtInProtection: "on" });
  assert.ok(env.rules.length > 200);
  assert.equal(env.rules.at(-1).condition.urlFilter, "||news.example^");
  assert.equal(env.alarm.periodInMinutes, 60);
  assert.equal(env.requests.length, 1);
  await env.change({ builtInProtection: "off" });
  assert.equal(env.rules.length, 0);
  assert.equal(env.alarm, undefined);
  env.now += 86400000;
  env.jobs.start();
  await env.settle();
  assert.equal(env.requests.length, 1);
});

test("iPhone and desktop-mode iPad use built-in protection by default", async () => {
  for (const nav of [{ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)" },
    { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 5 }]) {
    const env = mock({}, true, 30000, nav);
    await env.settle();
    assert.ok(env.rules.length > 200);
    assert.equal(env.requests.length, 1);
  }
});

test("independent exclusions migrate the combined list before changing either side", async () => {
  const host = "news.example";
  for (const scope of ["network", "cookies"]) {
    const env = mock({ autoUpdateFilters: "off", filterState: { updatedAt: lists.version, pausedSites: [host] } });
    await env.settle();
    const oldRules = env.rules;
    const change = (scope, paused) => env.message("pause-site", { scope, paused, host });
    assert.deepEqual([...(await env.message()).cookiePausedSites], [host]);
    const result = await change(scope, false);
    assert.deepEqual([...result.pausedSites], scope === "cookies" ? [host] : []);
    assert.deepEqual([...result.cookiePausedSites], scope === "network" ? [host] : []);
    assert.equal(env.rules.at(-1).action.type === "allowAllRequests", scope === "cookies");
    if (scope === "cookies") assert.equal(env.rules, oldRules);
    assert.ok((await change("invalid", true)).error);
    await env.change({ builtInProtection: "off" });
    await change("network", false);
    await change("cookies", true);
    await env.change({ builtInProtection: "on" });
    assert.deepEqual([...(await env.message()).cookiePausedSites], [host]);
    assert.ok(!env.rules.some(r => r.action.type === "allowAllRequests"));
    assert.equal(env.requests.length, 0);
  }
});
