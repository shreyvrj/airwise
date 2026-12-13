import { readFile } from 'node:fs/promises'
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const button = (page: Page, name: RegExp | string) => page.getByRole('button', { name })
const value = (page: Page, index: number) => page.locator('.reading strong').nth(index)

test('airport totals, chart details, and monthly deep links', async ({ page }) => {
  await page.goto('./')
  await expect(value(page, 0)).toHaveText('160,048')
  await expect(value(page, 1)).toHaveText('74.5%')
  await expect(value(page, 2)).toHaveText('74.5min')
  await expect(value(page, 3)).toHaveText('1.04%')
  await button(page, /^5 AM – 6 AM/).focus()
  await expect(page.getByRole('tooltip')).toContainText('2,781 flights')
  await button(page, 'By month').click()
  await page.reload()
  await expect(button(page, 'By month')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.point')).toHaveCount(12)
})

test('the route map filters flights by airport and reflects both comparison routes', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.goto('./')
  const map = page.getByRole('group', { name: 'Orlando route map' })
  await expect(map.getByRole('img')).toHaveAccessibleName(/92 destinations/)
  await expect(map.locator('.context-routes circle')).toHaveCount(92)
  const shortcuts = map.getByRole('button')
  await shortcuts.first().focus()
  for (let i = 0; i < (await shortcuts.count()); i++) {
    await expect(shortcuts.nth(i)).toBeFocused()
    await page.keyboard.press('Tab')
  }
  await expect(button(page, /^Destination/)).toBeFocused()
  const jfk = map.getByRole('button', { name: /^JFK/ })
  await jfk.click()
  await expect(value(page, 0)).toHaveText('5,009')
  await expect(jfk).toHaveAttribute('aria-pressed', 'true')
  await expect(map.getByRole('img')).toHaveAccessibleName(/to JFK/)
  await expect(page).toHaveURL(/dest=JFK/)
  await jfk.press('Enter')
  await expect(value(page, 0)).toHaveText('160,048')
  await expect(jfk).toHaveAttribute('aria-pressed', 'false')
  const boston = map.locator('circle[data-code="BOS"]')
  await boston.hover()
  await expect(map.getByText('BOS', { exact: true })).toBeVisible()
  await boston.click()
  await expect(page).toHaveURL(/dest=BOS/)
  await expect(map.getByRole('button', { name: /^BOS/ })).toHaveAttribute('aria-pressed', 'true')
  await page.goto('./?view=compare&a_dest=ATL&b_dest=JFK')
  await expect(map.getByRole('img')).toHaveAccessibleName(/to ATL and JFK/)
  await expect(map.locator('.route-focus')).toHaveCount(2)
})

test('search by code, filter by carrier, and export the matching groups', async ({ page }) => {
  await page.goto('./')
  await button(page, /^Destination/).click()
  const input = page.getByRole('combobox')
  await input.fill('atl')
  await input.press('Enter')
  await expect(value(page, 0)).toHaveText('8,140')
  await button(page, /^Airline /).click()
  await page.getByRole('option', { name: /Delta/ }).click()
  await expect(value(page, 0)).toHaveText('5,374')
  await expect(page.locator('.airlines .ranking li')).toHaveCount(4)
  const download = page.waitForEvent('download')
  await button(page, 'Export CSV').click()
  const file = await download
  const csv = await readFile(await file.path(), 'utf8')
  const rows = csv
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((s) => s.split(','))
  expect(rows.every((r) => r[1] === 'ATL' && r[2] === 'DL')).toBeTruthy()
  expect(rows.reduce((n, r) => n + Number(r[5]), 0)).toBe(5374)
  await button(page, 'Reset').click()
  await expect(value(page, 0)).toHaveText('160,048')
  await page.goBack()
  await expect(value(page, 0)).toHaveText('5,374')
})

test('arrival buffer recalculates the share, swap and reload preserve both options', async ({
  page,
}) => {
  await page.goto('./?dest=JFK')
  await button(page, 'Compare').click()
  const results = page.locator('.rate-row td')
  await expect(results).toHaveText(['91.7%', '51.4%'])
  await button(page, '60 min').click()
  await expect(results).toHaveText(['97.1%', '72.9%'])
  await button(page, 'Swap options').click()
  await page.reload()
  await expect(results).toHaveText(['72.9%', '97.1%'])
  await button(page, 'Overview').click()
  await expect(value(page, 0)).toHaveText('5,009')
})

test('sparse samples, no flights, and unavailable destinations', async ({ page }) => {
  await page.goto('./?dest=CHS')
  await expect(page.getByText(/Small sample. Only/)).toBeVisible()
  await expect(page.getByText('No late flights in this selection.')).toBeVisible()
  await button(page, /^Travel month/).click()
  await page.getByRole('option', { name: 'January' }).click()
  await expect(page.getByText('No flights for these filters')).toBeVisible()
  await button(page, 'Reset route filters').click()
  await expect(value(page, 0)).toHaveText('1')
  await page.goto('./?dest=NOT_REAL&month=18&airline=ZZ')
  await expect(value(page, 0)).toHaveText('160,048')
})

test('rankings dialog, methodology and filter keyboard controls', async ({ page }) => {
  await page.goto('./')
  await button(page, 'View all 11').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('li')).toHaveCount(11)
  await dialog.getByRole('button', { name: 'Flights', exact: true }).click()
  await expect(dialog.locator('li').first()).toContainText('Southwest')
  await page.keyboard.press('Escape')
  await button(page, 'Data guide').click()
  await expect(dialog).toContainText('15 minutes')
  await button(page, 'Close dialog').click()
  await button(page, /^Departure time/).focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(value(page, 0)).toHaveText('26,772')
})

test('share copies a link with the current filters', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('./?dest=ORD&month=3')
  await button(page, 'Share view').click()
  await expect(button(page, 'Share view')).toHaveText('Copied')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url())
})

test('narrow screens fit both views and the comparison controls', async ({ page }) => {
  for (const width of [320, 375, 768, 1024]) {
    await page.setViewportSize({ width, height: 810 })
    await page.goto('./')
    await expect(value(page, 0)).toBeVisible()
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width)
    await button(page, 'Compare').click()
    await expect(page.getByRole('table')).toBeVisible()
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width)
    await button(page, /^Departure time/)
      .last()
      .click()
    const list = await page.getByRole('listbox').boundingBox()
    expect(list!.x + list!.width).toBeLessThanOrEqual(width)
  }
})

test('no detected WCAG A or AA violations on the overview or comparison', async ({ page }) => {
  await page.goto('./')
  await expect(value(page, 0)).toBeVisible()
  for (const view of ['Overview', 'Compare']) {
    await button(page, view).click()
    if (view === 'Compare') await expect(page.getByRole('table')).toBeVisible()
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])])).toEqual(
      [],
    )
  }
})
