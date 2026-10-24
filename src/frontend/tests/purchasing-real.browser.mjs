// REAL production bundle on port 4174; dedicated headless Chrome on 9227.
// API responses are intercepted synthetic fixtures; no backend is contacted.
import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const targets = await (await fetch('http://127.0.0.1:9227/json')).json()
const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl)
await new Promise(resolve => ws.addEventListener('open', resolve, { once: true }))
let id=0; const pending=new Map(); const api=[]
ws.addEventListener('message', e => { const r=JSON.parse(e.data); if(r.id) { const p=pending.get(r.id); pending.delete(r.id); r.error?p.reject(r.error):p.resolve(r.result) } else if(r.method==='Network.requestWillBeSent' && new URL(r.params.request.url).pathname.startsWith('/api')) api.push(r.params.request.url) })
const call=(method,params={})=>new Promise((resolve,reject)=>{ const n=++id; pending.set(n,{resolve,reject}); ws.send(JSON.stringify({id:n,method,params})) })
const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value}
try {
await call('Network.enable'); await call('Page.enable')
await call('Emulation.setDeviceMetricsOverride',{width:1440,height:1070,deviceScaleFactor:1,mobile:false})
await call('Page.navigate',{url:'http://127.0.0.1:4174'})
for(let i=0;i<50;i++){if(await evaluate("!!document.querySelector('#username')"))break;await new Promise(r=>setTimeout(r,100))}
await evaluate('document.fonts.ready.then(()=>true)')
const folder=process.env.TEMP+'/aurevix-purchasing-final-review/';await mkdir(folder,{recursive:true})
const screenshot=async name=>{const r=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});await writeFile(folder+name,Buffer.from(r.data,'base64'))}

assert.equal(await evaluate("document.querySelector('.aurevix-login-demo-info') === null"),true)
await screenshot('login-real-light.png')
let expired=false
ws.addEventListener('message', async e=>{
 const r=JSON.parse(e.data)
 if(r.method !== 'Fetch.requestPaused')return
 const { requestId,request }=r.params
 const path=new URL(request.url).pathname
 const rejected=path.endsWith('/login') && JSON.parse(request.postData).password === 'wrong'
 const status=rejected || (path.endsWith('/me') && expired) ? 401 : 200
 const body=path.endsWith('/login') ? (rejected ? { message:'Invalid username or password.' } : { accessToken:'test-only-token' }) : { id:'fixture',username:'fixture-user',roles:[process.env.AUREVIX_TEST_ROLE || 'PurchasingManager'] }
 await call('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(JSON.stringify(body)).toString('base64')})
})
await call('Fetch.enable',{patterns:[{urlPattern:'*/api/*',requestStage:'Request'}]})
const fill=async password=>evaluate(`(()=>{const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;for(const [id,value] of ${JSON.stringify([['username','fixture-user'],['password',password]])}){const e=document.getElementById(id);setter.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}))}document.querySelector('form').requestSubmit()})()`)
await fill('wrong');await new Promise(r=>setTimeout(r,150))
assert.match(await evaluate("document.querySelector('[role=alert]').textContent"),/Invalid username/)
assert.equal(await evaluate("document.querySelector('.aurevix-login-demo-info') === null"),true)
await fill('test-only-input');await new Promise(r=>setTimeout(r,150))
assert.equal(await evaluate("!!document.querySelector('.aurevix-profile-card')"),true)
assert.equal(await evaluate("!!document.querySelector('.p01')"),false)
assert.equal(await evaluate("!!document.querySelector('.aurevix-admin')"),false)
await evaluate("document.querySelector('.aurevix-profile-card button').click()")
await new Promise(r=>setTimeout(r,150))
assert.match(await evaluate("document.querySelector('[role=status]').textContent"),/Verified: fixture-user/)
expired=true
await evaluate("document.querySelector('.aurevix-profile-card button').click()")
await new Promise(r=>setTimeout(r,150))
assert.match(await evaluate("document.querySelector('[role=alert]').textContent"),/Session expired/)
assert.equal(api.filter(url=>url.endsWith('/login')).length,2)
assert.equal(api.filter(url=>url.endsWith('/me')).length,3)
console.log('PASS: real production UI uses login/me endpoints, rejects invalid login without demo fallback, verifies profile, and clears session on 401 (intercepted synthetic responses; no backend).')
await call('Fetch.disable')
} finally { ws.close() }
