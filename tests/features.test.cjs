const {test, before, beforeEach, afterEach} = require('node:test');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
let api, dom, saved, writes, resizeObservers;
before(async()=>{api=await require('./runtime.cjs')()});
beforeEach(()=>{
 dom=new JSDOM('<html><head><title>Home / X</title><link rel="shortcut icon" href="https://x.com/favicon.ico"></head><body></body></html>',{url:'https://x.com/home'});
 for(const key of ['window','document','MutationObserver','sessionStorage'])global[key]=dom.window[key];
 saved={};writes=[];resizeObservers=[];
 global.chrome={runtime:{getURL:p=>'https://extension.invalid/'+p,lastError:undefined},storage:{local:{
  get(keys,cb){cb(Object.fromEntries(keys.filter(k=>k in saved).map(k=>[k,saved[k]])))},
  set(values,cb){writes.push(values);Object.assign(saved,values);cb()}
 }}};
 global.ResizeObserver=class{
  constructor(cb){this.callback=cb;resizeObservers.push(this)}
  observe(target){this.target=target}
  disconnect(){this.target=null}
 };
});
afterEach(()=>dom.window.close());
const tick=()=>new Promise(r=>setTimeout(r,0));
function tabs(items){
 document.body.innerHTML='<div data-testid="primaryColumn"><div role="tablist" data-testid="ScrollSnap-List">'+items.map(([name,selected,href])=>`<div role="presentation"><a role="tab" aria-selected="${!!selected}" ${href?`href="${href}"`:''}><span>${name}</span></a></div>`).join('')+'</div></div>';
 const nodes=[...document.querySelectorAll('[role=tab]')];
 nodes.forEach(t=>t.addEventListener('click',e=>{e.preventDefault();nodes.forEach(n=>n.setAttribute('aria-selected',String(n===t)))}));
 return nodes;
}
test('all rapid independent settings persist and each promise reports its write',async()=>{
 const requested=[{stickyHeader:'off'},{homeButton:'off'},{exploreButton:'off'}];
 assert.deepEqual(await Promise.all(requested.map(api.setStorage)),requested);
 assert.deepEqual(saved,Object.assign({},...requested));assert.equal(writes.length,3);
});
test('shared storage returns defaults and surfaces runtime errors',async()=>{
 assert.equal(await api.getStorage('timelineWidth'),700);
 assert.deepEqual(await api.getStorage(['homeButton','customCss']),{homeButton:'on',customCss:''});
 chrome.runtime.lastError={message:'Quota exceeded'};
 await assert.rejects(api.setStorage({customCss:'x'}),/Quota exceeded/);
 await assert.rejects(api.getStorage('customCss'),/Quota exceeded/);
});
test('Following selects by identity after reorder, then leaves it selected',()=>{
 const nodes=tabs([['Following',false],['My list',true],['For you',false]]);
 api.changeFollowingTimeline('on');assert.equal(nodes[0].getAttribute('aria-selected'),'true');
 api.changeFollowingTimeline('on');assert.equal(nodes[1].getAttribute('aria-selected'),'false');
});
test('Following supports localized text when the link identifies the feed',()=>{
 const nodes=tabs([['Para ti',true],['Siguiendo',false,'/home?f=live']]);
 api.changeFollowingTimeline('on');assert.equal(nodes[1].getAttribute('aria-selected'),'true');
});
test('Following does not switch search/profile tabs or an unidentified Home tab',()=>{
 for(const pathname of ['/search','/someone','/home']){
  dom.reconfigure({url:'https://x.com'+pathname});const nodes=tabs([['Top',true],['Latest',false]]);
  api.changeFollowingTimeline('on');assert.equal(nodes[0].getAttribute('aria-selected'),'true');
 }
});
test('custom CSS works offline, survives unrelated settings, and can be cleared',async()=>{
 api.changeCustomCss('body { color: red; }');
 await api.applyStaticFeatures({homeButton:'off'});
 assert.equal(document.getElementById('custom-css').textContent,'body { color: red; }');
 assert.equal(document.head.lastElementChild.id,'custom-css');
 api.changeCustomCss('');assert.equal(document.getElementById('custom-css').textContent,'');
});
test('stylesheet setup never fetches remote code and is idempotent',async()=>{
 const originalFetch=global.fetch;global.fetch=()=>{throw new Error('unexpected remote dependency')};
 try{await api.addStylesheets();await api.addStylesheets();assert.equal(document.querySelectorAll('link[id^=mt-]').length,1)}finally{global.fetch=originalFetch}
});
test('unchanged style application emits no DOM mutation and preserves custom cascade',async()=>{
 api.changeCustomCss('body {color: red}');api.addStyles('test','body {color: blue}');
 let mutations=0;const observer=new MutationObserver(records=>mutations+=records.length);
 observer.observe(document.head,{subtree:true,childList:true,characterData:true});
 for(let i=0;i<100;i++)api.addStyles('test','body {color: blue}');
 await tick();assert.equal(mutations,0);assert.equal(document.head.lastElementChild.id,'custom-css');observer.disconnect();
});
test('Grok reuses handlers/observers, supports late drawers, and disconnects on disable',()=>{
 const clickHandlers=new Set();const add=document.addEventListener.bind(document),remove=document.removeEventListener.bind(document);
 document.addEventListener=(t,fn,...rest)=>{if(t==='click')clickHandlers.add(fn);add(t,fn,...rest)};
 document.removeEventListener=(t,fn,...rest)=>{if(t==='click')clickHandlers.delete(fn);remove(t,fn,...rest)};
 document.body.innerHTML='<button><svg><path></path></svg></button>';
 document.querySelector('path').setAttribute('d',api.selectors.grokSvg.match(/d="([^"]+)"/)[1]);
 api.enableGrokDrawerOnGrokButtonClick('on');document.querySelector('button').click();
 document.body.insertAdjacentHTML('beforeend','<div data-testid="GrokDrawer"><div data-testid="GrokDrawerHeader"><span>A</span><span>B</span></div></div>');
 for(let i=0;i<100;i++)api.enableGrokDrawerOnGrokButtonClick('on');
 assert.equal(clickHandlers.size,1);assert.equal(resizeObservers.length,1);
 const drawer=document.querySelector('[data-testid=GrokDrawer]');assert.ok(drawer.classList.contains('mt-grok-drawer-enabled'));
 const header=drawer.firstElementChild;header.innerHTML='<button>Closed</button>';
 resizeObservers[0].callback([{target:header}]);assert.ok(!drawer.classList.contains('mt-grok-drawer-enabled'));
 api.enableGrokDrawerOnGrokButtonClick('off');assert.equal(clickHandlers.size,0);assert.equal(resizeObservers[0].target,null);
});
test('title notifications can be disabled and re-enabled without stale observers',async()=>{
 api.changeTitleNotifications('off');document.title='(3) Home / X';await tick();assert.equal(document.title,'Home / X');
 api.changeTitleNotifications('on');assert.equal(document.title,'(3) Home / X');
 document.title='(4) Home / X';await tick();assert.equal(document.title,'(4) Home / X');
});
test('title processing safely handles a missing favicon and replaced title node',async()=>{
 document.querySelector('link').remove();api.changeTitleNotifications('off');
 const title=document.createElement('title');title.textContent='(5) Notifications / X';document.querySelector('title').replaceWith(title);
 await tick();assert.equal(document.title,'Notifications / X');
});
test('mutation filtering examines every record and every changed node',()=>{
 const style=document.createElement('style');style.id='mt-style-example';const post=document.createElement('article');
 const record=(nodes,target=document.body)=>({target,addedNodes:nodes,removedNodes:[]});
 assert.equal(api.isMutationSkippable([record([style],document.head),record([post])]),false);
 assert.equal(api.isMutationSkippable([record([style,post])]),false);
 assert.equal(api.isMutationSkippable([record([style],document.head)]),true);
 assert.equal(api.isMutationSkippable([record([post],document.createElement('nav'))]),false);
});
test('search handlers do not accumulate and a missing placeholder is safe',()=>{
 document.body.innerHTML='<div data-testid="sidebarColumn"><form role="search"><input></form></div>';
 const handlers=new Map();const add=document.addEventListener.bind(document);
 document.addEventListener=(type,fn,options)=>{if(!handlers.has(type))handlers.set(type,new Set());handlers.get(type).add(fn);add(type,fn,options)};
 for(let i=0;i<100;i++)api.addSmallerSearchBarStyle();
 assert.equal(handlers.get('click').size,1);assert.equal(handlers.get('focusin').size,1);
});
test('all supported timeline widths are applied and invalid values leave them unchanged',()=>{
 for(const width of [600,650,700,750,800]){api.changeTimelineWidth(width);assert.match(document.getElementById('mt-style-timelineWidth').textContent,new RegExp(`width: ${width}px`))}
 api.changeTimelineWidth('bad');assert.match(document.getElementById('mt-style-timelineWidth').textContent,/800px/);
});
test('the complete content-script lifecycle initializes offline and applies setting changes',async()=>{
 const {rollup}=require('rollup');const path=require('path');
 const bundle=await rollup({input:path.join(__dirname,'../content-scripts/src/index.js')});
 const {output}=await bundle.generate({format:'iife'});await bundle.close();
 const page=new JSDOM('<html><head><title>Home / X</title></head><body><main role="main"><div data-testid="primaryColumn"></div></main></body></html>',{url:'https://x.com/home',runScripts:'outside-only'});
 const values={};const listeners=[];const failures=[];
 page.window.chrome={runtime:{getURL:p=>'https://extension.invalid/'+p},storage:{onChanged:{addListener:fn=>listeners.push(fn)},local:{get(keys,cb){cb(Object.fromEntries(keys.filter(k=>k in values).map(k=>[k,values[k]])))}}}};
 page.window.fetch=()=>{throw new Error('Startup must work offline')};
 page.window.console.error=(...args)=>failures.push(args.join(' '));
 page.window.eval(output[0].code);
 await new Promise(r=>setTimeout(r,80));
 assert.ok(page.window.document.getElementById('mt-style-timelineWidth'));
 values.customCss='body { color: red; }';await listeners[0]({customCss:{newValue:values.customCss}},'local');
 values.homeButton='off';await listeners[0]({homeButton:{newValue:'off'}},'local');
 assert.equal(page.window.document.getElementById('custom-css').textContent,values.customCss);
 assert.ok(page.window.document.getElementById('mt-style-home'));
 await new Promise(r=>setTimeout(r,80));assert.deepEqual(failures,[]);
 page.window.close();
});

test('Hide For You follows tab identity and removes hiding outside Home',()=>{
 const nodes=tabs([['Following',false],['My list',true],['For you',false]]);
 api.changeHomeTabVisibility({ hideForYouTimeline: 'on' });
 assert.equal(nodes[1].getAttribute('aria-selected'),'true');
 assert.ok(nodes[2].parentElement.classList.contains('mt-hidden-home-tab'));
 assert.ok(!nodes[0].parentElement.classList.contains('mt-hidden-home-tab'));
 dom.reconfigure({url:'https://x.com/search'});
 api.changeHomeTabVisibility({ hideForYouTimeline: 'on' });
 assert.equal(document.querySelector('.mt-hidden-home-tab'),null);
 assert.equal(document.getElementById('mt-style-hiddenHomeTabs'),null);
});
test('Hide For You can be disabled without leaving hidden tabs',()=>{
 const nodes=tabs([['For you',true],['Following',false]]);
 api.changeHomeTabVisibility({ hideForYouTimeline: 'on' });api.changeHomeTabVisibility({ hideForYouTimeline: 'off' });
 assert.equal(document.querySelector('.mt-hidden-home-tab'),null);
 assert.equal(document.getElementById('mt-style-hiddenHomeTabs'),null);
});

const css = selector => window.getComputedStyle(document.querySelector(selector));

function pinnedTabs() {
  document.body.innerHTML = `
    <div data-app-frame><main class="max-w-(--x-main-column-width)">
      <header data-page-header data-top-chrome>
        <div role="tablist">
          <button role="tab" data-pinned-timeline="123">Following</button>
          <button role="tab" data-pinned-timeline="following">Siguiendo</button>
          <button role="tab" data-pinned-timeline="for-you" aria-selected="true">Para ti</button>
        </div>
        <div id="other" role="tablist"><button role="tab">Other</button></div>
      </header>
    </main></div>`;
  const tabs = [...document.querySelectorAll('[data-pinned-timeline]')];
  for (const tab of tabs) tab.addEventListener('click', () => {
    for (const item of tabs) item.setAttribute('aria-selected', String(item === tab));
  });
  return tabs;
}

test('Following uses pinned IDs once per Home visit and preserves later feed choices', () => {
  const [list, following, forYou] = pinnedTabs();
  api.changeFollowingTimeline('on');
  assert.equal(following.getAttribute('aria-selected'), 'true');
  forYou.click();
  api.changeFollowingTimeline('on');
  assert.equal(forYou.getAttribute('aria-selected'), 'true');
  dom.reconfigure({url:'https://x.com/search'});
  api.changeFollowingTimeline('on');
  dom.reconfigure({url:'https://x.com/home/'});
  api.changeFollowingTimeline('on');
  assert.equal(following.getAttribute('aria-selected'), 'true');
  list.click();
  api.changeFollowingTimeline('on');
  api.changeHomeTabVisibility({ hideForYouTimeline: 'on' });
  assert.equal(list.getAttribute('aria-selected'), 'true');
  assert.equal(window.getComputedStyle(forYou).display, 'none');
  assert.notEqual(window.getComputedStyle(list).display, 'none');
});

test('Hide For you waits for a usable Following tab and handles recycled IDs', () => {
  const [list, following, forYou] = pinnedTabs();
  following.disabled = true;
  api.changeHomeTabVisibility({ hideForYouTimeline: 'on' });
  assert.notEqual(window.getComputedStyle(forYou).display, 'none');
  following.disabled = false;
  api.changeHomeTabVisibility({ hideForYouTimeline: 'on' });
  assert.equal(following.getAttribute('aria-selected'), 'true');
  assert.equal(window.getComputedStyle(forYou).display, 'none');
  forYou.dataset.pinnedTimeline = '123';
  list.dataset.pinnedTimeline = 'for-you';
  api.changeHomeTabVisibility({ hideForYouTimeline: 'on' });
  assert.notEqual(window.getComputedStyle(forYou).display, 'none');
  assert.equal(window.getComputedStyle(list).display, 'none');
  api.changeHomeTabVisibility({ hideForYouTimeline: 'off' });
  assert.notEqual(window.getComputedStyle(list).display, 'none');
});

test('Home community filtering leaves lists, opaque pins, Following and For you alone', () => {
  const [opaque, following, forYou] = pinnedTabs();
  opaque.insertAdjacentHTML('afterend', `
    <button data-pinned-timeline="community:17">Local news</button>
    <button data-pinned-timeline="88" data-community-id="88">Design</button>
    <button data-pinned-timeline="list:8" aria-label="Your Communities">Your Communities</button>
    <button aria-label="Edit pinned timelines">+</button>`);
  const hidden = () => [...document.querySelectorAll('button')].filter(tab =>
    window.getComputedStyle(tab).display === 'none').map(tab => tab.textContent);
  api.changeHomeTabVisibility({ hideCommunityTabs: 'on' });
  assert.deepEqual(hidden(), ['Local news', 'Design']);
  assert.equal(forYou.getAttribute('aria-selected'), 'true');
  api.changeHomeTabVisibility({ hidePinnedTabs: 'on' });
  assert.deepEqual(hidden(), ['Following', 'Local news', 'Design', 'Your Communities']);
  assert.notEqual(window.getComputedStyle(following).display, 'none');
  api.changeHomeTabVisibility({ hidePinnedTabs: 'on', hideForYouTimeline: 'on' });
  assert.equal(following.getAttribute('aria-selected'), 'true');
  assert.equal(window.getComputedStyle(forYou).display, 'none');
  api.changeHomeTabVisibility();
  assert.deepEqual(hidden(), []);
});

test('a presentation wrapper shared with Following never hides the whole strip', () => {
  const [pin, following, forYou] = pinnedTabs();
  const parent = document.createElement('div');
  parent.setAttribute('role', 'presentation');
  pin.before(parent);
  parent.append(pin, following, forYou);
  api.changeHomeTabVisibility({ hidePinnedTabs: 'on' });
  assert.equal(window.getComputedStyle(pin).display, 'none');
  for (const node of [parent, following, forYou]) assert.notEqual(window.getComputedStyle(node).display, 'none');
});

test('an active community waits for Following and survives delayed selection without duplicate clicks', () => {
  const [community, following] = pinnedTabs();
  community.dataset.pinnedTimeline = 'community-23';
  community.click();
  let clicks = 0;
  following.click = () => { clicks++; };
  following.disabled = true;
  const update = () => api.changeHomeTabVisibility({ hideCommunityTabs: 'on', hideForYouTimeline: 'on' });
  update();
  assert.equal(clicks, 0);
  following.disabled = false;
  for (let i = 0; i < 10; i++) update();
  assert.equal(clicks, 1);
  assert.notEqual(window.getComputedStyle(community).display, 'none');
  following.setAttribute('aria-selected', 'true');
  community.setAttribute('aria-selected', 'false');
  update();
  assert.equal(window.getComputedStyle(community).display, 'none');
  community.dataset.pinnedTimeline = 'list-23';
  update();
  assert.notEqual(window.getComputedStyle(community).display, 'none');
});

test('classic community links and Your Communities are scoped to Home and preserve lists', () => {
  const nodes = tabs([
    ['Para ti', false, '/home?f=for_you'], ['Siguiendo', true, '/home?f=live'],
    ['Group', false, '/i/communities/123'], ['Your Communities', false],
    ['Your Communities', false, '/i/lists/456'],
  ]);
  const hidden = () => nodes.map(tab => window.getComputedStyle(tab.parentElement).display === 'none');
  api.changeHomeTabVisibility({ hideCommunityTabs: 'on' });
  assert.deepEqual(hidden(), [false, false, true, true, false]);
  api.changeHomeTabVisibility({ hidePinnedTabs: 'on' });
  assert.deepEqual(hidden(), [false, false, true, true, true]);
  dom.reconfigure({ url: 'https://x.com/i/communities/123' });
  api.changeHomeTabVisibility({ hideCommunityTabs: 'on', hidePinnedTabs: 'on' });
  assert.deepEqual(hidden(), Array(5).fill(false));
});

test('overlapping feed preferences wait for X to confirm a delayed switch without duplicate clicks', () => {
  const [, following, forYou] = pinnedTabs();
  let clicks = 0;
  following.click = () => { clicks += 1; };
  for (let i = 0; i < 20; i++) {
    api.changeFollowingTimeline('on');
    api.changeHomeTabVisibility({ hideForYouTimeline: 'on' });
  }
  assert.equal(clicks, 1);
  assert.notEqual(window.getComputedStyle(forYou).display, 'none');
  following.setAttribute('aria-selected', 'true');
  forYou.setAttribute('aria-selected', 'false');
  api.changeHomeTabVisibility({ hideForYouTimeline: 'on' });
  assert.equal(window.getComputedStyle(forYou).display, 'none');
});

test('legacy feed links take priority over list and off-site links with matching labels', () => {
  const nodes = tabs([
    ['Following',false,'/i/lists/123'], ['For you',false,'https://example.org/home?f=for_you'],
    ['Para ti',true,'/home?f=for_you'], ['Siguiendo',false,'/home?f=live'],
  ]);
  api.changeHomeTabVisibility({ hideForYouTimeline: 'on' });
  assert.equal(nodes[3].getAttribute('aria-selected'), 'true');
  assert.equal(window.getComputedStyle(nodes[2].parentElement).display, 'none');
  assert.notEqual(window.getComputedStyle(nodes[1].parentElement).display, 'none');
});

test('current X feed layout settings target the intended elements and restore on navigation', () => {
  pinnedTabs();
  document.querySelector('main').insertAdjacentHTML('beforeend', `
    <ul><li data-index="1"><div role="article" data-href="/user/status/1"><article role="none"></article></div></li></ul>`);
  api.changeTimelineWidth(750);
  const style = document.getElementById('mt-style-timelineWidth').textContent;
  assert.match(style, /--x-main-column-width:\s*min\(750px, calc\(100vw - \d+px\)\)/);
  assert.match(style, /--x-timeline-max-width:\s*var\(--x-main-column-width\)/);
  api.changeStickyHeader('off');
  api.changeTimelineTabs('on');
  api.changeTimelineBorders('on');
  api.changeTweetBorders('on');
  assert.equal(css('header').position, 'static');
  assert.equal(css('[role=tablist]').display, 'none');
  assert.notEqual(css('#other').display, 'none');
  assert.equal(css('main').getPropertyValue('border-inline-color'), 'transparent');
  assert.equal(css('[role=article]').getPropertyValue('border-bottom-color'), 'rgba(0, 0, 0, 0)');
  dom.reconfigure({url:'https://x.com/notifications'});
  api.changeTimelineTabs('on');
  api.changeStickyHeader('on');
  api.changeTimelineBorders('off');
  api.changeTweetBorders('off');
  assert.notEqual(css('[role=tablist]').display, 'none');
  assert.notEqual(css('header').position, 'static');
  assert.notEqual(css('main').getPropertyValue('border-inline-color'), 'transparent');
  assert.notEqual(css('[role=article]').getPropertyValue('border-bottom-color'), 'rgba(0, 0, 0, 0)');
});

test('Writer mode follows native Home editor focus and leaves dialogs and posts alone after blur', () => {
  document.body.innerHTML = `
    <div data-app-frame><aside data-app-frame-nav></aside><main>
      <header data-page-header></header>
      <div id="draft" contenteditable="true" role="textbox">Unsent</div>
      <div role="dialog"><div id="modal" contenteditable="true" role="textbox"></div></div>
      <ul><li data-index="0"><div role="article" data-href="/test/status/42">
        <div id="reply" contenteditable="true" role="textbox"></div>
      </div></li></ul>
    </main><aside></aside></div>`;
  const draft = document.getElementById('draft');
  const distractions = ['[data-app-frame-nav]', 'main + aside', 'header', '[role=article]'];
  api.changeWriterMode('on');
  for (const id of ['modal', 'reply', 'draft']) {
    document.getElementById(id).focus();
    // jsdom caches computed styles across focus changes.
    document.body.dataset.focused = id;
    for (const selector of distractions) assert.equal(css(selector).visibility, id === 'draft' ? 'hidden' : 'visible', selector);
    assert.equal(css('#draft').visibility, 'visible');
  }
  draft.blur();
  delete document.body.dataset.focused;
  for (const selector of distractions) assert.equal(css(selector).visibility, 'visible', selector);
  draft.focus();
  dom.reconfigure({url:'https://x.com/search'});
  api.changeWriterMode('on');
  assert.equal(document.getElementById('mt-style-writerMode'), null);
  assert.equal(document.activeElement, draft);
  assert.equal(draft.textContent, 'Unsent');
});

test('Writer mode supports classic Home and turns off without replacing the text box', () => {
  document.body.innerHTML = `
    <header role="banner"></header>
    <main><div data-testid="primaryColumn">
      <div data-testid="ScrollSnap-List"></div>
      <textarea data-testid="tweetTextarea_0">Unsent</textarea>
      <article data-testid="tweet"></article>
    </div></main>`;
  const editor = document.querySelector('textarea');
  editor.focus();
  api.changeWriterMode('on');
  for (const selector of ['article', 'header', '[data-testid="ScrollSnap-List"]']) assert.equal(css(selector).visibility, 'hidden');
  assert.equal(css('textarea').visibility, 'visible');
  api.changeWriterMode('off');
  assert.equal(css('article').visibility, 'visible');
  assert.equal(document.activeElement, editor);
  assert.equal(editor.value, 'Unsent');
});

test('promotions and topic controls preserve ordinary posts, video players and unrelated carousels', () => {
  document.body.innerHTML = `
    <main><div data-testid="primaryColumn">
      <article id="ordinary"><div data-testid="placementTracking"><video></video></div></article>
      <div data-testid="placementTracking"><article id="sponsored"></article></div>
      <div role="article" data-promoted="true"></div>
      <section aria-labelledby="accessible-list-1">
        <div id="topics" aria-label="Topics to follow Carousel"></div>
        <div id="lists" aria-label="Lists Carousel"></div>
      </section>
    </div></main>`;
  api.changePromotedPosts('on');
  api.changeTopicsToFollow('on');
  for (const selector of ['#sponsored', '[data-promoted]', '#topics']) assert.equal(css(selector).display, 'none');
  for (const selector of ['#ordinary', 'video', '#lists']) assert.notEqual(css(selector).display, 'none');
  api.changePromotedPosts('off');
  api.changeTopicsToFollow('off');
  for (const selector of ['#sponsored', '[data-promoted]', '#topics']) assert.notEqual(css(selector).display, 'none');
});

test('view and engagement settings cover late posts while leaving icons and actions visible', () => {
  api.staticFeatures.timeline({replyCount:'hide', retweetCount:'off', likeCount:'hide', hideViewCount:'on'});
  const actions = ['reply', 'retweet', 'like'];
  document.body.innerHTML = `
    <main><div role="group">
      ${actions.map(action => `<div data-engagement-action="${action}"><button>
        <span class="x-engagement-pill"><svg></svg><span class="x-animated-count-visual">23</span></span>
      </button></div>`).join('')}
      <a href="/test/status/123/analytics">123 views</a>
      <a href="/test/status/123/analytics?ref=link">Post views</a>
      <button data-testid="unlike"><span>23</span></button>
    </div>
    <a id="profile-likes" href="/test/likes">Likes</a></main>`;
  for (const action of actions) {
    const group = `[data-engagement-action="${action}"]`;
    assert.equal(css(group + ' .x-animated-count-visual').visibility, 'hidden');
    assert.equal(css(group + ' svg').visibility, 'visible');
    assert.notEqual(css(group + ' button').display, 'none');
  }
  assert.equal(css('[data-testid=unlike] span').visibility, 'hidden');
  assert.equal(css('#profile-likes').visibility, 'visible');
  assert.equal(css('[href$="/analytics"]').display, 'none');
  assert.equal(css('[href*="/analytics?"]').display, 'none');
  assert.notEqual(css('[role=group]').display, 'none');
  api.staticFeatures.timeline({replyCount:'show', retweetCount:'on', likeCount:'show', hideViewCount:'off'});
  for (const count of document.querySelectorAll('.x-animated-count-visual')) assert.equal(window.getComputedStyle(count).visibility, 'visible');
  assert.notEqual(css('[href$="/analytics"]').display, 'none');
});

test('profile counts leave text and navigation intact', () => {
  document.body.innerHTML = `
    <nav><a href="/i/following"><span>Following</span></a></nav>
    <main><a href="/test/following"><span>7</span><span>Following</span></a>
      <a href="/test/verified_followers"><span>11</span><span>Followers</span></a></main>`;
  api.staticFeatures.timeline({followCount:'hide'});
  for (const count of document.querySelectorAll('main span:first-child')) assert.equal(window.getComputedStyle(count).visibility, 'hidden');
  assert.equal(css('main span:last-child').visibility, 'visible');
  assert.equal(css('nav span').visibility, 'visible');
  api.staticFeatures.timeline({followCount:'show'});
  assert.equal(css('main span').visibility, 'visible');
});

test('profile media styling is removed when a grid disappears or the user leaves the profile', () => {
  dom.reconfigure({url:'https://x.com/user'});
  document.head.insertAdjacentHTML('beforeend', '<meta content="x://user?screen_name=user">');
  document.body.innerHTML = `
    <div data-testid="sidebarColumn"><div aria-label="Photos" tabindex="0">
      <div id="grid"><div style="padding-bottom: 56.25%;"></div></div></div></div>`;
  api.changeRecentMedia('on');
  assert.ok(document.querySelector('#grid.mt-recentMedia-photoGrid'));
  document.querySelector('meta').remove();
  api.changeRecentMedia('on');
  assert.equal(document.querySelector('.mt-recentMedia-photoGrid'), null);
  assert.equal(document.getElementById('mt-style-recentMedia'), null);
});

test('localized Explain post buttons permit the Grok drawer and clean up on disable', () => {
  document.body.innerHTML = `
    <button aria-label="Explicar"><svg data-icon="icon-logo-grok"></svg></button>
    <div data-testid="GrokDrawer"></div>`;
  api.enableGrokDrawerOnGrokButtonClick('on');
  document.querySelector('button').click();
  assert.ok(document.querySelector('.mt-grok-drawer-enabled'));
  api.enableGrokDrawerOnGrokButtonClick('off');
  assert.equal(document.querySelector('.mt-grok-drawer-enabled'), null);
});

test('new installs prefer Following and an explicit saved choice always wins', async () => {
  const keys = ['followingTimeline', 'hideForYouTimeline'];
  assert.deepEqual(await api.getStorage(keys), {followingTimeline:'on',hideForYouTimeline:'on'});
  Object.assign(saved, {followingTimeline:'off',hideForYouTimeline:'off'});
  assert.deepEqual(await api.getStorage(keys), {followingTimeline:'off',hideForYouTimeline:'off'});
});

test('X reasserting a notification title cannot trap the page in a mutation loop', async () => {
  const title = document.querySelector('title');
  let restores = 0;
  const site = new MutationObserver(() => {
    // Bound the mock so a regression fails instead of hanging the test process.
    if (document.title === 'Home / X' && restores < 20) {
      restores++;
      document.title = '(3) Home / X';
    }
  });
  site.observe(title, { childList: true, characterData: true, subtree: true });
  api.changeTitleNotifications('off');
  document.title = '(3) Home / X';
  await tick();
  document.head.appendChild(document.createElement('meta'));
  await tick();
  site.disconnect();
  assert.equal(restores, 1);
  document.title = '(4) Home / X';
  await tick();
  assert.equal(document.title, 'Home / X');
  api.changeTitleNotifications('on');
  assert.equal(document.title, '(4) Home / X');
});

test('restoring the same favicon badge does not repeatedly rewrite the icon', async () => {
  const icon = document.querySelector('link');
  const original = 'https://x.com/favicon-pip.2.ico';
  let restores = 0;
  const site = new MutationObserver(() => {
    if (icon.href === 'https://x.com/favicon.ico' && restores < 20) {
      restores++;
      icon.href = original;
    }
  });
  site.observe(icon, { attributes: true, attributeFilter: ['href'] });
  api.changeTitleNotifications('off');
  icon.href = original;
  await tick();
  site.disconnect();
  assert.equal(restores, 1);
  api.changeTitleNotifications('on');
  api.changeTitleNotifications('off');
  assert.equal(icon.href, 'https://x.com/favicon.ico');
  api.changeTitleNotifications('on');
  assert.equal(icon.href, original);
});
