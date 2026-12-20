// Navigation shared by the ticket 07 comparisons.
import assert from 'node:assert/strict'

export const button = (root, name) => root.getByRole('button', { name, exact: true })
export const heading = (page, name) => page.getByRole('heading', { name, exact: true })
export const chart = (page) => page.getByRole('group', { name: /^Net worth chart/ })

export async function visit(page, width, name) {
  const main = page.getByRole('navigation', { name: 'Main' })
  if (width < 900) {
    await button(main, /^More/).click()
    const hub = page.getByRole('navigation', { name: 'More' })
    const tile = button(hub, /Net worth/)
    await tile.waitFor()
    assert.doesNotMatch(await tile.innerText(), /\$/)
    await button(hub, new RegExp(name)).click()
  } else await button(main, name).click()
  if (name === 'Net worth') await chart(page).waitFor()
  else await heading(page, 'EC2 instances').waitFor()
}
