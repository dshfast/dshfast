import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {realpathSync} from 'node:fs';
import {applyPluginSchema, pluginSchemas} from '../../../../apps/web/scripts/plugin-schemas.mjs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../../',import.meta.url)),app=root+'apps/web';
const {build}=createRequire(app+'/package.json')('esbuild');
const {Miniflare,convertV4MiniflareOptions}=createRequire(realpathSync(app+'/node_modules/@cloudflare/vite-plugin/package.json'))('miniflare');
test('administrator reconciliation unlocks only settled, version-matched newsletter operations',{timeout:60000},async t=>{
 const built=await build({stdin:{resolveDir:app,loader:'ts',contents:`import {createNewsletterHandler} from ${JSON.stringify(root+'packages/cloudflare-worker/dshfast-cloudflare-worker-newsletter/src/index.ts')};
 export default {fetch(request,env){const auth={async session(){const id=request.headers.get('x-user');return id?{id,email:id+'@example.test',username:id,emailVerified:request.headers.get('x-unverified')!=='true'}:undefined;}};
 const mail={ready(){return false;}};return createNewsletterHandler(auth,mail)(request,env);}};`},bundle:true,write:false,format:'esm',platform:'neutral',target:'es2022',logLevel:'silent'});
 const calls=[];
 const outboundService=async request=>{calls.push(request.url);throw new Error('Membership operations must stay in D1');};
 const mf=new Miniflare(convertV4MiniflareOptions({workers:['a','b'].map(name=>({name,script:built.outputFiles[0].text,modules:true,compatibilityDate:'2026-10-30',d1Databases:{AUTH_DB:'consent'},bindings:{NEWSLETTER_ENABLED:'false',AUTH_BASE_URL:'https://localhost',SITE_ADMIN_USER_IDS:'["admin"]'},outboundService}))}));
 try{
  const db=await mf.getD1Database('AUTH_DB','a');
  await t.test('replaying the additive migration preserves legacy evidence without inferring current consent',async()=>{
   await db.prepare(`CREATE TABLE dsh_newsletter_consent (
    email TEXT PRIMARY KEY,token_hash TEXT NOT NULL UNIQUE,state TEXT NOT NULL,
    consent_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,revision INTEGER DEFAULT 0,operation_at INTEGER DEFAULT 0
   )`).run();
   await db.prepare("INSERT INTO dsh_newsletter_consent VALUES ('archived@example.test','historical','confirmed',100,101,2,0)").run();
   const schema=pluginSchemas().find(row=>row.name==='@dshfast/cloudflare-worker-newsletter');
   const query=async sql=>(await db.prepare(sql).all()).results;
   await applyPluginSchema(schema,query);
   await applyPluginSchema(schema,query);
   assert.deepEqual(await db.prepare('SELECT token_hash,local_claim,revision FROM dsh_newsletter_consent').first(),{token_hash:'historical',local_claim:0,revision:2});
   assert.equal(await db.prepare('SELECT email FROM dsh_newsletter_members').first(),null);
   await db.prepare("DELETE FROM dsh_newsletter_consent WHERE email='archived@example.test'").run();
  });
  const a=await mf.getWorker('a'),b=await mf.getWorker('b');
  const req=(path='/reconcile',body,user='admin',method=body===undefined?'GET':'POST',headers={})=>new Request('https://localhost/api/saas/newsletter'+path,{method,headers:{...(user?{'x-user':user}:{}),origin:'https://localhost',...(body===undefined?{}:{'content-type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const seed=async(state='confirming',revision=2,at=Date.now()-61000)=>db.prepare(`INSERT INTO dsh_newsletter_consent (email,token_hash,state,consent_at,expires_at,revision,operation_at)
   VALUES ('alice@example.test','token',?,?,?, ?,?) ON CONFLICT(email) DO UPDATE SET state=excluded.state,revision=excluded.revision,operation_at=excluded.operation_at`).bind(state,Date.now(),Date.now()+86400000,revision,at).run();
  const input=revision=>({email:'alice@example.test',expectedRevision:revision,reviewedProvider:true});
  await t.test('untrusted callers and active operations cannot use recovery',async()=>{
   assert.equal((await a.fetch(req('/reconcile',undefined,null))).status,401);assert.equal((await a.fetch(req('/reconcile',undefined,'alice'))).status,403);
   await seed('confirming',2,Date.now());
   const list=await(await a.fetch(req())).json();assert.equal(list.items[0].reconcilable,false);assert.ok(!JSON.stringify(list).includes('token_hash'));
   assert.equal((await a.fetch(req('/reconcile',{...input(2),reviewedProvider:false}))).status,400);
   assert.equal((await a.fetch(req('/reconcile',input(2)))).status,409);
   assert.equal((await a.fetch(req('/reconcile',input(2),'admin','POST',{origin:'https://evil.test'}))).status,403);
   assert.equal(calls.length,0);
  });
  await t.test('concurrent recovery reads confirmed D1 consent but only one revision can commit',async()=>{
   await seed();
   await db.prepare("INSERT INTO dsh_newsletter_members VALUES ('alice@example.test','confirmed',100,100)").run();
   const responses=await Promise.all([a.fetch(req('/reconcile',input(2))),b.fetch(req('/reconcile',input(2)))]);
   assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
   const row=await db.prepare('SELECT state,revision,operation_at FROM dsh_newsletter_consent').first();assert.deepEqual(row,{state:'confirmed',revision:3,operation_at:0});
   const stale=await db.prepare("UPDATE dsh_newsletter_consent SET state='revoked' WHERE email='alice@example.test' AND state='confirming' AND revision=2").run();assert.equal(stale.meta.changes,0);
  });
  await t.test('D1 failure leaves the lock intact and a legacy opt-out overrides previously confirmed membership',async()=>{
   await seed('unsubscribing',4);
   await db.prepare("ALTER TABLE dsh_newsletter_members RENAME TO hidden_members").run();
   assert.equal((await a.fetch(req('/reconcile',input(4)))).status,503);
   assert.equal((await db.prepare('SELECT state FROM dsh_newsletter_consent').first()).state,'unsubscribing');
   await db.prepare('ALTER TABLE hidden_members RENAME TO dsh_newsletter_members').run();
   assert.equal((await a.fetch(req('/reconcile',input(4)))).status,200);
   assert.equal((await db.prepare('SELECT state FROM dsh_newsletter_members').first()).state,'revoked');
   assert.deepEqual(await(await a.fetch(req('',undefined,'alice'))).json(),{subscribed:false});
  });
  await t.test('legacy, expired and revoked proof cannot activate a subscription; fresh consent works while signup is paused',async()=>{
   const token='a'.repeat(64);
   const hash=createHash('sha256').update(token).digest('hex');
   const proof=(local,expires)=>db.prepare("UPDATE dsh_newsletter_consent SET local_claim=?,token_hash=?,state='pending',expires_at=? WHERE email='alice@example.test'").bind(local,hash,expires).run();
   const confirm=()=>a.fetch(req('/confirm',{token},null));
   await proof(0,Date.now()+60000);assert.equal((await confirm()).status,400);
   await proof(1,Date.now()-1);assert.equal((await confirm()).status,400);
   const future=Date.now()+60000;await proof(1,future);
   assert.equal((await confirm()).status,200);assert.equal((await confirm()).status,200);
   assert.deepEqual(await(await a.fetch(req('',undefined,'alice'))).json(),{subscribed:true});
   await db.prepare('UPDATE dsh_newsletter_consent SET expires_at=0').run();
   await db.prepare('DELETE FROM dsh_newsletter_consent WHERE local_claim=1 AND expires_at < ?').bind(Date.now()).run();
   assert.equal((await confirm()).status,400);
   assert.deepEqual(await(await a.fetch(req('',undefined,'alice'))).json(),{subscribed:true});
   assert.equal((await a.fetch(req('',undefined,'alice','DELETE',{'x-unverified':'true'}))).status,403);
   assert.equal((await a.fetch(req('',undefined,'alice','DELETE'))).status,200);
   assert.equal((await a.fetch(req('',undefined,'alice','DELETE'))).status,200);
   assert.equal((await confirm()).status,400);
   assert.deepEqual(await(await a.fetch(req('',undefined,'alice'))).json(),{subscribed:false});
   assert.deepEqual(calls,[]);
  });
 }finally{await mf.dispose();}
});
