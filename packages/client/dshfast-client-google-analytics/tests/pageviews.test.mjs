import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { pageViewScript, FRAME_PATH } from '../../../cloudflare-worker/dshfast-cloudflare-worker-google-analytics/src/pageviews.ts';
const origin = 'https://product.example.test';
const env = {AUTH_BASE_URL:origin,SITE_DEPLOYMENT_ENVIRONMENT:'production'};
const values = {analytics:{google:{enabled:true,measurementId:'G-TEST123456'}}};

test('native navigation sends only allowlisted path changes without dropping pending public views on a private transition',async()=>{
  const pages = { list:async()=>[{path:'/'},{path:'/public',availableLocales:['en']}] };
  const script = await pageViewScript(pages,env,origin,values);
  const frames=[],listeners=new Map();
  const target = {navigator:{},setTimeout:()=>1,clearTimeout:()=>{},location:new URL(origin+'/?private=query#fragment'), addEventListener(name,listener){listeners.set(name,listener);},
    document:{createElement(name){assert.equal(name,'iframe');return{contentWindow:{},style:{},setAttribute(key,value){this[key]=value;},remove(){this.removed=true;}};},body:{append(frame){frames.push(frame);}}}};
  target.window=target;
  target.history={pushState(data,title,address){assert.equal(this,target.history);target.location=new URL(address,target.location);return 42;},
    replaceState(data,title,address){target.location=new URL(address,target.location);}};
  runInNewContext(script.replace(/^<script[^>]*>/u,'').replace(/<\/script>$/u,''),target);
  assert.equal(frames.length,1);assert.equal(frames[0].sandbox,'allow-scripts allow-same-origin');assert.equal(frames[0].referrerPolicy,'no-referrer');
  assert.equal(frames[0].tabIndex,-1);assert.equal(frames[0]['aria-hidden'],'true');
  assert.equal(target.history.pushState({},'private title','/?token=x'),42);
  target.history.replaceState({},'x','/#prompt');assert.equal(frames.length,1);
  assert.throws(()=>target.history.pushState({},'','https://['));assert.equal(frames.length,1);
  target.history.pushState({},'private','/public?token=42');assert.equal(frames.length,2);assert.equal(frames[0].removed,undefined);
  target.history.replaceState({},'private','/app/session/test?account=1');assert.equal(frames[1].removed,undefined);
  listeners.get('message')({origin:'null',source:frames[0].contentWindow,data:'dsh:page-view-complete'});assert.equal(frames[0].removed,undefined);
  listeners.get('message')({origin,source:frames[0].contentWindow,data:'dsh:page-view-complete'});assert.ok(frames[0].removed);
  for(const path of ['/app','/zh/app','/login','/app/workspace/hidden','/unregistered'])target.history.pushState({},'',path);
  assert.equal(frames.length,2);target.location=new URL(origin+'/');listeners.get('popstate')();assert.equal(frames.length,3);
  listeners.get('pageshow')({persisted:false});assert.equal(frames.length,3);
  listeners.get('pageshow')({persisted:true});assert.equal(frames.length,4);
  for (const optOut of ['flag', 'consent', 'browser']) {
    target['ga-disable-G-TEST123456'] = optOut === 'flag';
    target.dataLayer = optOut === 'consent' ? [['consent','update',{analytics_storage:'denied'}]] : [];
    target.navigator.globalPrivacyControl = optOut === 'browser';
    target.history.pushState({}, '', '/');
    assert.equal(frames.length, 4, optOut);
  }
  assert.deepEqual(frames.map(f=>f.src),['/','/public','/','/'].map(path=>FRAME_PATH+'?path='+encodeURIComponent(path)));
});
