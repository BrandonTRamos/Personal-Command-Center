// Run against VITE_DEMO=1 npm run dev. Uses demo tasks only.
import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright'

const url = process.env.TASK_ADD_TEST_URL ?? 'http://127.0.0.1:5173/'
const browser = await chromium.launch()
try {
  const mobile = await browser.newPage(devices['Pixel 7'])
  await mobile.addInitScript(() => {
    const showPicker = HTMLInputElement.prototype.showPicker
    window.duePickerCalls = []
    HTMLInputElement.prototype.showPicker = function () {
      if (this.type === 'date') {
        const { top, bottom } = this.getBoundingClientRect()
        window.duePickerCalls.push({
          active: navigator.userActivation.isActive,
          inView: top >= 0 && bottom <= innerHeight,
        })
      }
      return showPicker.call(this)
    }
  })
  const checkMobileDue = async (entry) => {
    const sheet = mobile.getByRole('dialog', { name: 'Add task' })
    assert.equal(await sheet.getByLabel('Due', { exact: true }).evaluate(input => input === document.activeElement), true,
      `Mobile ${entry} should focus Due first`)
    assert.deepEqual(await mobile.evaluate(() => window.duePickerCalls), [{ active: true, inView: true }],
      `Mobile ${entry} should open the visible date field’s picker during the tap`)
  }
  const addTask = { name: 'Add task', exact: true }
  await mobile.goto(url)
  await mobile.getByRole('button', addTask).tap()
  await checkMobileDue('Today')

  await mobile.goto(url)
  const tabs = mobile.getByRole('navigation', { name: 'Main' })
  await tabs.getByRole('button', { name: 'Tasks', exact: true }).tap()
  await mobile.locator('.screen-head').getByRole('button', addTask).tap()
  await checkMobileDue('Tasks')

  await mobile.goto(url)
  // Notes is reached through More on the phone.
  await tabs.getByRole('button', { name: /^More\b/ }).tap()
  await mobile.locator('.more-link').filter({ hasText: 'Notes' }).tap()
  await mobile.getByRole('button', { name: 'Make “Contractor quotes so far” a task' }).tap()
  await checkMobileDue('Notes')

  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await desktop.goto(url)
  await desktop.getByRole('button', addTask).click()
  const sheet = desktop.getByRole('dialog', { name: 'Add task' })
  assert.equal(await sheet.getByLabel('Title').evaluate(input => input === document.activeElement), true,
    'Desktop Today should focus Title first')
  console.log('PASS: Mobile Today, Tasks and Notes open the Due picker. Desktop Today focuses Title.')
} finally {
  await browser.close()
}
