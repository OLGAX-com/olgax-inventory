// Start Vite in real mode. All API requests are intercepted in this test context.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

const base = new URL(process.env.AUREVIX_FRONTEND_URL || 'http://127.0.0.1:5173')
assert.ok(['127.0.0.1','localhost'].includes(base.hostname))
const preview = process.env.AUREVIX_EXPECT_PREVIEW === 'true'
const output = process.env.AUREVIX_SCREENSHOT_DIR
if (output) await mkdir(output,{recursive:true})
const browser = await chromium.launch({...(process.env.AUREVIX_BROWSER_PATH ? {executablePath:process.env.AUREVIX_BROWSER_PATH} : {})})
const user = {id:'qa-manager',username:'layout-test',roles:['BranchManager']}
const catalog = Array.from({length:12},(_,i)=>({id:'item-'+i,sku:'TEST-'+i,name:'Test product '+(i+1),
  status:'Active',category:i%2?'Dry goods':'Household',barcode:null}))
const stocks = catalog.map((p,i)=>({skuId:p.id,quantity:i*2,threshold:4,version:'test'}))
// An active catalog entry without local stock must remain outside the dashboard and CSV.
catalog.push({id:'unassigned',sku:'NOT-LOCAL',name:'Catalog only',category:'Other',status:'Active',barcode:null})
const pages = ['Home','Inventory','Requests','History','Exceptions','Reports','Staff Details','Profile','Settings','Chat']
try {
  for (const [width, theme] of [[1440,'light'],[1280,'dark'],[820,'dark'],[390,'light']]) {
    const context = await browser.newContext({viewport:{width,height:900}})
    try {
      await context.addCookies([{name:'aurevix-branch-session',value:'fixture-session-token',domain:base.hostname,
        httpOnly:true,secure:true,sameSite:'Strict',path:'/api/auth/branch-session'}])
      const page = await context.newPage()
      const failures=[]
      page.on('pageerror',e=>failures.push(e.message))
      let unavailable=false
      await page.addInitScript(username=>sessionStorage.setItem('aurevix-branch-user',username),user.username)
      await page.route('**/api/**',async route=>{
        const path=new URL(route.request().url()).pathname
        if (path==='/api/auth/branch-session') {
          assert.equal(route.request().method(), 'POST')
          assert.equal(route.request().headers()['x-aurevix-restore'], '1')
          assert.match((await route.request().allHeaders()).cookie ?? '', /aurevix-branch-session=fixture-session-token/)
          return route.fulfill({json:{user,accessToken:'fixture-token',expiresAtUtc:new Date(Date.now()+600000).toISOString()}})
        }
        if (path==='/api/auth/me') return route.fulfill({json:user})
        if (path==='/api/auth/me/settings') return route.fulfill({json:{...user,fullName:'Test Manager',email:''}})
        if (path==='/api/auth/email-verification/me') return route.fulfill({json:{
          maskedEmail:null,verifiedEmail:null,emailRegistered:false,emailConfirmed:false,codePending:false,resendCooldownSeconds:0,
        }})
        if (path==='/api/chat/conversations') return route.fulfill({json:[]})
        if (path==='/api/branch/workspace') return unavailable ? route.fulfill({status:503}) : route.fulfill({json:{
          member:{locationId:'qa',code:'QA',name:'Layout test branch',address:'Test location',fullName:'Test Manager',theme,notificationsReadUtc:null},
          stocks,catalog,entries:[],warehouses:[{id:'w',name:'Test warehouse'}],
          members:[{...user,name:'Test Manager'},{id:'clerk',username:'clerk',name:'Test Clerk',roles:['BranchStaff']}],
        }})
        if (path==='/api/branch/personal-details') return route.fulfill({json:{details:{firstName:'Test',lastName:'Manager'},displayName:'Test Manager'}})
        if (path==='/api/branch/me/employment') return route.fulfill({json:{jobRole:'BranchManager',accountStatus:'Active',warehouse:null,
          joinedDate:null,experienceMonths:null,employmentType:null,employeeId:null,monthlySalary:null,salaryCurrency:null}})
        failures.push('Unexpected request: '+route.request().method()+' '+path)
        return route.fulfill({status:403})
      })
      await page.goto(base.href)
      const shell=page.locator('.bm-shell--'+theme)
      const home = shell.locator('.bm-dashboard-hero')
      await home.getByRole('heading',{name:'Layout test branch',exact:true}).waitFor()
      await home.getByText('Branch ID: QA',{exact:true}).waitFor()
      assert.equal(await home.locator('.bm-dashboard-mode').count(),0)
      for (const label of pages) {
        const menu=shell.getByRole('button',{name:'Open navigation'})
        if(await menu.isVisible()) await menu.click()
        await shell.locator('nav').getByRole('button',{name:label,exact:true}).click()
        const main=shell.locator('main')
        if(label==='Profile') await main.getByLabel('Monthly salary',{exact:true}).waitFor()
        if(label==='Settings') await main.getByRole('heading',{name:'Change password',exact:true}).waitFor()
        if(preview && !['Inventory','Chat','Profile','Settings'].includes(label)) await main.getByText('Preview data',{exact:true}).waitFor()
        else assert.equal(await main.getByText('Preview data',{exact:true}).count(),0)
        assert.equal(await shell.getByRole('button',{name:/^refresh$/i}).count(),0,'Refresh on '+label)
        assert.equal(await main.getByText('Real Mode',{exact:true}).count(),0,'Real Mode on '+label)
        assert.equal(await main.getByText('Moratuwa Branch',{exact:true}).count(),0)
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow at '+width+' on '+label)
        if(label==='Inventory'){
          const inventory=main.locator('.bm-inventory-page')
          const table=inventory.getByRole('table')
          const search=inventory.getByRole('searchbox')
          const rows=table.locator('tbody tr')
          const footer=inventory.locator('footer')
          const tabs=inventory.getByRole('group',{name:'Stock status'})
          const clear=inventory.getByRole('button',{name:'Clear filters'})
          assert.deepEqual(await inventory.locator('.bmi-metric strong').allTextContents(),['12','9','2','1'])
          assert.equal(await rows.count(),8)
          assert.equal(await inventory.getByText('Catalog only').count(),0)
          await table.getByRole('button',{name:'View details for Test product 1',exact:true}).click()
          const dialog=main.getByRole('dialog',{name:'Product details'})
          await dialog.getByText('Not provided',{exact:true}).waitFor()
          await dialog.getByText('Out of Stock',{exact:true}).waitFor()
          await dialog.getByRole('button',{name:'Close'}).click()
          await table.getByRole('button',{name:'Test product 1',exact:true}).click()
          await dialog.waitFor()
          await page.keyboard.press('Escape')
          await dialog.waitFor({state:'hidden'})

          await footer.getByRole('button',{name:'Next'}).click()
          assert.equal(await rows.count(),4)
          await search.fill('test-2')
          assert.equal(await rows.count(),1)
          await rows.getByText('Low Stock',{exact:true}).waitFor()
          await search.fill('test product')
          await inventory.getByRole('combobox',{name:'Category',exact:true}).selectOption('Household')
          await tabs.getByRole('button',{name:'Low Stock'}).click()
          assert.equal(await rows.count(),1)
          await rows.getByText('TEST-2',{exact:true}).waitFor()
          await search.fill('nothing matches')
          await inventory.getByText('No inventory items match these filters.').waitFor()
          assert.equal(await inventory.getByRole('button',{name:'Export CSV'}).isDisabled(),true)
          await clear.click()

          await tabs.getByRole('button',{name:'In Stock'}).click()
          await footer.getByRole('button',{name:'Next'}).click()
          assert.equal(await rows.count(),1)
          const download=page.waitForEvent('download')
          await inventory.getByRole('button',{name:'Export CSV'}).click()
          const file=await download
          const csv=await readFile(await file.path(),'utf8')
          assert.equal(csv.split('\r\n').length,10)
          assert.ok(csv.includes('"TEST-3"') && csv.includes('"TEST-11"'))
          assert.doesNotMatch(csv,/NOT-LOCAL|Low Stock|Out of Stock/)
          await clear.click()
          const size=footer.getByRole('combobox',{name:'Rows per page',exact:true})
          await size.selectOption({label:'12'})
          assert.equal(await rows.count(),12)
          await size.selectOption({label:'8'})
          await main.getByRole('heading',{name:'Physical stock count'}).waitFor()
          await inventory.locator('.bmi-scroll').evaluate(el=>{el.scrollLeft=0})
        }
        if(output) await page.screenshot({path:join(output,width+'-'+theme+'-'+label.replaceAll(' ','-')+'.png'),fullPage:true})
      }
      unavailable=true
      await page.reload()
      const error = page.locator('.bm-real-manager main').getByRole('alert')
      await error.waitFor()
      assert.equal(await page.locator('.bm-preview-panel').count(),0)
      unavailable=false
      await error.getByRole('button',{name:'Reload',exact:true}).click()
      await home.getByText('Branch ID: QA',{exact:true}).waitFor()
      assert.deepEqual(failures,[])
    } finally { await context.close() }
  }
  console.log('Verified ten destinations, both themes, four viewport sizes and workspace error handling.')
} finally { await browser.close() }
