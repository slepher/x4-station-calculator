import { test as base } from '../../test-setup'
import { expect, type Page } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import { setupLogicFlow } from './helpers/setupLogicFlow'
import { dragWareToTarget } from './helpers/dragLogicFlow'

// Raw trace capture avoids the ZIP writer hanging in the local Node 26 runtime.
const test = base.extend({
  browser: async ({ playwright }, use) => {
    const browser = await playwright.chromium.launch({
      channel: 'chrome', headless: true, tracesDir: process.env.LF_TRACE_DIR
    })
    await use(browser)
    await browser.close()
  }
})
if (process.env.LF_TRACE_DIR) test.use({ trace: 'off' })

const node = (page: Page, ware: string) => page.locator(`.production-group .flow-node[data-ware-id="${ware}"]`)
async function snapshot(page: Page) {
  return page.evaluate(() => (window as any).logicFlowStore.groups.map((g: any) => ({
    id: g.id, nodes: g.nodes.map((n: any) => ({ wareId: n.wareId, moduleId: n.moduleId, lineage: n.lineage, source: n.source, isRoot: n.isRoot }))
  })))
}

test.describe('LF audit regressions', () => {
  test.beforeEach(async ({ page, context }, info) => {
    if (process.env.LF_TRACE_DIR) {
      await context.tracing.start({ name: info.title.replace(/\W+/g, '-'), screenshots: true, snapshots: true })
    }
    await setupLogicFlow(page, 'clean')
  })
  test.afterEach(async ({ context }) => {
    if (process.env.LF_TRACE_DIR) await context.tracing.stop()
  })

  for (const reload of [false, true]) {
    test(`LF-01 promoted microchips survive claytronics deletion reload=${reload}`, async ({ page }, info) => {
      await dragWareToTarget(page, 'claytronics')
      await node(page, 'microchips').locator('button[title="提升为手动"]').click()
      await page.screenshot({ path: info.outputPath('promoted.png'), fullPage: true })
      if (reload) {
        await page.getByTestId('toolbar-save-btn').click()
        const save = page.getByTestId('dialog-backdrop')
        await save.locator('input').fill('LF-01 round trip')
        await save.getByRole('button', { name: /^保存$|^Save$/ }).click()
        await expect(save).toBeHidden()
        await page.getByTestId('toolbar-load-btn').click()
        const plan = page.getByTestId('dialog-backdrop').locator('.group').filter({ hasText: 'LF-01 round trip' })
        await plan.getByRole('button', { name: /加载|Load/ }).click()
        await expect(page.getByTestId('dialog-backdrop')).toBeHidden()
      }
      await node(page, 'claytronics').locator('button[title="删除"]').click()
      await expect(node(page, 'microchips')).toBeVisible()
      await expect(node(page, 'siliconwafers')).toBeVisible()
      await expect(node(page, 'silicon')).toBeVisible()
      await expect(page.locator('.production-group .flow-node')).toHaveCount(4)
      await page.screenshot({ path: info.outputPath('retained-upstream.png'), fullPage: true })
      await writeFile(info.outputPath('domain-state.json'), JSON.stringify(await snapshot(page), null, 2))
    })
  }

  test('LF-02 archive last card and restore directly', async ({ page }, info) => {
    await expect(page.locator('.build-flow-zone')).toHaveCount(0)
    await dragWareToTarget(page, 'hullparts')
    await expect(page.locator('.build-flow-line-card')).toHaveCount(1)
    await page.locator('.build-flow-line-card .archive-btn').click()
    await page.screenshot({ path: info.outputPath('last-card-archived.png'), fullPage: true })
    await expect(page.locator('.build-flow-zone')).toBeVisible()
    await page.locator('.build-flow-zone').getByRole('button', { name: /已归档.*1|Archived.*1/ }).click()
    await page.screenshot({ path: info.outputPath('archive-list.png'), fullPage: true })
    await page.getByRole('button', { name: /^恢复$|^Restore$/ }).click()
    await expect(page.locator('.build-flow-line-card')).toHaveCount(1)
    await expect(page.locator('.production-group')).toHaveCount(1)
    await page.screenshot({ path: info.outputPath('restored.png'), fullPage: true })
  })

  test('LF-03 independent mixed lineage energy investigation', async ({ page }, info) => {
    await dragWareToTarget(page, 'hullparts')
    await page.locator('.production-group .group-lock-control label').click()
    await page.locator('.race-btn').filter({ hasText: /Terran/i }).click()
    await dragWareToTarget(page, 'computronicsubstrate', 0, { expectedStatus: 'normal' })
    await node(page, 'computronicsubstrate').locator('button[title="删除"]').click()
    await expect(node(page, 'energycells')).toHaveCount(2)
    await page.screenshot({ path: info.outputPath('remaining-energy.png'), fullPage: true })
    const state = await snapshot(page)
    expect(state[0].nodes.filter((n: any) => n.wareId === 'energycells').map((n: any) => n.lineage).sort()).toEqual(['default', 'terran'])
    await writeFile(info.outputPath('remaining-domain-state.json'), JSON.stringify(state, null, 2))
  })
})
