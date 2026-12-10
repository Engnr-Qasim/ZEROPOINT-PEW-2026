import assert from 'node:assert/strict'
import console from 'node:console'
import { env } from 'node:process'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const { chromium } = await import(env.ZEROPOINT_PLAYWRIGHT_MODULE ? pathToFileURL(env.ZEROPOINT_PLAYWRIGHT_MODULE).href : 'playwright')
const origin = env.ZEROPOINT_QA_URL ?? 'http://127.0.0.1:4173'
const output = env.ZEROPOINT_QA_SCREENSHOTS ?? 'qa/screenshots'
await mkdir(output, { recursive: true })
const browser=await chromium.launch({executablePath:env.ZEROPOINT_QA_BROWSER || undefined })
try {
for(const [width,height] of [[1366,768],[1280,720]]){
 const page=await browser.newPage({viewport:{width,height},acceptDownloads:true})
 const errors=[];page.on('pageerror',error=>errors.push(error.message))
 async function shot(name,target) {
   if(target) await page.locator(target).first().scrollIntoViewIfNeeded()
   assert.ok(await page.evaluate(()=>globalThis.document.body.scrollWidth<=globalThis.document.documentElement.clientWidth+2))
   if(width===1366) await page.screenshot({path:join(output,name+'.png'),animations:'disabled'})
   console.log(width,name)
 }
 const journey=page.getByRole('navigation',{name:'Guided live demonstration'})
 const next=name=>journey.getByRole('link',{name,exact:true}).click()
 await page.goto(origin)
 if (width === 1280 && env.ZEROPOINT_QA_OFFLINE === '1') {
   await page.waitForFunction(() => Boolean(globalThis.navigator.serviceWorker?.controller))
   await page.context().setOffline(true)
   await page.reload()
 }
 await page.getByRole('link',{name:'Start guided live demo'}).waitFor();await shot('01-opening')
 await page.getByRole('link',{name:'Start guided live demo'}).click()
 await page.getByRole('heading',{name:'Welcome back'}).waitFor();await shot('02-sign-in')
 await page.getByRole('link',{name:'Open local demo workspace'}).click()
 await journey.waitFor();await shot('03-workspace')
 await next('Peshawar')
 await page.getByLabel('Infrastructure layer').selectOption('power')
 await page.locator('.city-map [data-layer=power]').first().waitFor()
 const marker=page.locator('.map-marker').filter({has:page.locator('title',{hasText:'Lady Reading Hospital'})})
 await marker.hover();assert.match(await page.locator('.map-callout').textContent(),/Lady Reading/)
 await marker.click();await page.locator('.city-directory h2').filter({hasText:'Lady Reading'}).waitFor()
 await shot('04-peshawar','.city-map')
 await next('Organization');await page.getByRole('region',{name:'Operational model'}).waitFor()
 await page.locator('.cascade-node').nth(1).hover();await shot('05-organization','.organization-field .cascade-graph')
 await page.getByRole('link',{name:'Inspect dependencies'}).click()
 await page.locator('.dependency-field').waitFor()
 await page.locator('.dependency-peer').first().hover()
 await shot('06-dependencies','.dependency-field')
 await page.getByRole('link',{name:'Inspect weaknesses in X-RAY'}).click()
 await page.getByRole('button',{name:'Run X-RAY',exact:true}).click()
 await page.locator('.scan-field[data-scan=true]').waitFor();await page.getByText(/X-RAY complete/).waitFor()
 await shot('07-x-ray','.scan-field')
 await page.getByRole('link',{name:'Test virtual prevention'}).click()
 const board=page.locator('.cascade-board')
 const operational=await board.locator('.cascade-node[data-state=operational]').count()
 assert.ok(operational>0)
 await page.getByRole('button',{name:'Run simulation',exact:true}).click()
 await page.waitForFunction(n=>globalThis.document.querySelectorAll('.cascade-board .cascade-node[data-state=operational]').length<n,operational)
 await shot('08-cascade','.cascade-board .cascade-graph')
 await page.getByRole('button',{name:'Apply preventive measures',exact:true}).click()
 await page.getByText('Prevention applied',{exact:true}).waitFor()
 await next('Before / after')
 assert.ok(await page.locator('.cascade-edge[data-preserved=true]').count())
 await shot('09-prevention','.comparison-networks')
 await next('Recovery')
 await page.locator('.restoration-timeline meter').first().waitFor()
 await shot('10-recovery','.restoration-board')
 await next('Passport')
 await page.getByRole('heading',{name:'Institutional Resilience Passport'}).waitFor()
 assert.match(await page.getByLabel('Stress test').textContent(),/Peshawar power failure exercise/)
 await shot('11-passport','.report-network .cascade-graph')
 const pending=page.waitForEvent('download')
 await page.getByRole('button',{name:'Download PDF'}).click()
 assert.equal((await pending).suggestedFilename(),'zeropoint-passport.pdf')
 assert.deepEqual(errors,[])
 await page.close()
}
}finally{await browser.close()}
