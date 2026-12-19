import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
const browser = await chromium.launch({channel:'chrome'})
try {
  for (const app of ['website','desktop']) {
    const root = resolve('apps', app)
    const { preview } = await import(root+'/node_modules/vite/dist/node/index.js')
    const server = await preview({root,preview:{host:'127.0.0.1',port:0}})
    try {
      const context = await browser.newContext({viewport:{width:1366,height:900}})
      const page = await context.newPage()
      page.setDefaultTimeout(5000)
      await page.goto(server.resolvedUrls.local[0])
      await page.locator('img[src="/printhub.svg"]').first().waitFor()
      await page.evaluate(()=>document.fonts.ready)
      assert(await page.evaluate(()=>[...document.fonts].some(f=>f.family.includes("Outfit Variable") && f.status==="loaded") && document.querySelector('img').naturalWidth>0))
      assert.equal(await page.locator('.btn').first().evaluate(el=>getComputedStyle(el).getPropertyValue('--primary').trim()), '#7c3aed')
      if(process.argv.includes('accessibility')){
        const {violations} = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
        for(const v of violations)console.error(app,v.id,v.nodes.map(n=>n.target))
        if(violations.length)process.exitCode=1
      }
      const click = name=>page.getByRole('button',{name,exact:true}).click()
      if(app==='desktop'){
        await click('Continue in local test mode')
        await page.getByPlaceholder(/Warangal/).fill('Sample shop')
        await page.getByRole('checkbox').check()
        await click('Continue')
        for(const label of ['Print queue','Files','Transfer','PDF tools','Ink saver','Devices','Shop mode','Settings','Home']){
          await page.locator('.navbtn',{hasText:label}).click()
          await page.locator('.navbtn.on',{hasText:label}).waitFor()
          assert(await page.locator('main').innerText())
        }
        if (process.argv.includes('workflow')) {
          await page.setViewportSize({width:820,height:820})
          await click('Settings')
          await page.getByRole('checkbox',{name:'Dark mode'}).press('Space')
          await page.locator('html.dark').waitFor()
          await click('Home')
          await click('Receive files')
          await page.getByRole('dialog').waitFor()
          await click('Close')
        }
      } else {
        await page.setViewportSize({width:375,height:800})
        await click('Menu')
        await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Download', exact: true }).click()
        await page.getByText('Windows downloads').waitFor()
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      }
      await context.close()
    } finally {server.httpServer.close()}
  }
} finally {await browser.close()}
