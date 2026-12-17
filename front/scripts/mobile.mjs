// Mobile checks against `vite preview` (port 4317), with touch emulation.
import { chromium, devices } from 'playwright-core'

const base = process.env.BASE_URL ?? 'http://localhost:4317/'
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' })
const context = await browser.newContext({ ...devices['Pixel 7'] })
const page = await context.newPage()
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
const check = (name, ok, detail = '') => {
  if (!ok) process.exitCode = 1
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${detail}`)
}

// A shared day is fixed even in another time zone. The final daf of Niddah has only one side.
await page.goto(`${base}#/?date=2027-06-07&lang=en`)
const time = page.locator('main time')
await time.waitFor()
check('both calendars on shared day', /June 7, 2027/.test(await time.innerText()) && /Sivan 5787/.test(await time.innerText()))
check('only the printed side is shown', await page.getByRole('link', { name: /Open amud 73a/ }).count() === 1 &&
  await page.getByRole('link', { name: /Open amud 73b/ }).count() === 0)
const dailyShare = await page.locator('.density strong').innerText()
check('single-sided daf uses that side, not half of it', dailyShare === await page.locator('main .v-list-item__append').first().innerText())
await page.getByRole('button', { name: 'Next day' }).tap()
await page.locator('time[datetime="2027-06-08"]').waitFor()
check('both calendars advance across the cycle', /3 Sivan 5787/.test(await time.innerText()) &&
  await page.getByRole('link', { name: /Berachos.*2/ }).count() > 0)
await page.locator('main').getByRole('button', { name: 'Share', exact: true }).filter({ hasText: 'Share' }).tap()
const dialog = page.getByRole('dialog')
const link = new URL(await dialog.getByRole('textbox').inputValue())
check('share preserves the new date', link.hash === '#/?date=2027-06-08&lang=en', link.href)
const preview = dialog.locator('img')
await preview.waitFor()
check('share preview is a landscape PNG', await preview.evaluate(async (image) => {
  await image.decode()
  return image.naturalWidth >= 1200 && image.naturalWidth / image.naturalHeight === 1200 / 630 &&
    (await fetch(image.src)).headers.get('Content-Type') === 'image/png'
}))
await dialog.getByRole('button', { name: 'Close sharing dialog' }).tap()

// Masechtot: one tap on a row opens the masechet.
await page.goto(`${base}#/masechtot`)
await page.waitForTimeout(1200)
await page.getByRole('link', { name: /Nazir/ }).first().tap()
await page.waitForTimeout(800)
check('tap on Nazir row opens it', page.url().includes('#/masechet/nazir'), page.url())

await page.goto(`${base}#/masechet/nazir?amud=33b`)
const detail = page.locator('section[aria-labelledby="selected-amud"]')
await detail.getByRole('button', { name: 'Share', exact: true }).tap()
await dialog.locator('img').waitFor()
check('amud share highlights the commentary on a side with no Gemara',
  (await dialog.locator('img').getAttribute('alt')).includes('Tosfos: 92%') &&
  (await dialog.getByRole('textbox').inputValue()).endsWith('#/masechet/nazir?amud=33b&lang=en'))
await dialog.getByRole('button', { name: 'Close sharing dialog' }).tap()

// Masechet: a tap on the heatmap selects an amud without scrolling to the top.
await page.goto(`${base}#/masechet/pesachim?amud=100a`)
await page.waitForTimeout(1500)
const heatmap = page.locator('.page-heatmap')
await heatmap.scrollIntoViewIfNeeded()
const before = await page.evaluate(() => window.scrollY)
const box = await heatmap.boundingBox()
await page.touchscreen.tap(box.x + box.width * 0.5, box.y + 60)
await page.waitForTimeout(800)
const after = await page.evaluate(() => window.scrollY)
check('heatmap tap keeps scroll', Math.abs(after - before) < 40, `${before} -> ${after}`)
check('heatmap tap changes amud', !page.url().includes('amud=100a'), page.url())
const tooltip = await page.evaluate(() =>
  [...document.body.children].some((e) => e.style?.position === 'absolute' && e.style.display !== 'none' && e.innerText && getComputedStyle(e).opacity !== '0'),
)
check('heatmap tap shows a tooltip', tooltip)

// Pesachim: Rashi and Rashbam are two texts.
const text = await page.locator('main').innerText()
check('Pesachim lists Rashbam', /Rashbam/.test(text) && !/Rashi \/ Rashbam/.test(text))
check('no page errors', errors.length === 0, errors.join(' | '))
await browser.close()
