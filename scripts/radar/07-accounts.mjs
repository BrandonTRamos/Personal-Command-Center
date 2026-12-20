// Exercise the complete existing Net worth and Fidelity suite against both demo versions.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { clock, withDemo } from './demo.mjs'

for (const version of process.argv.length > 2 ? process.argv.slice(2) : ['current', 'baseline']) {
  await withDemo(version, async (open) => {
    const { page } = await open({
      width: 390,
      theme: 'light',
      before: (initialPage) => initialPage.setDefaultTimeout(90000),
    })
    const url = page.url()
    await page.close()
    const { stdout } = await promisify(execFile)(process.execPath, ['scripts/net-worth-browser-check.mjs'], {
      env: {
        ...process.env,
        TZ: 'America/New_York',
        NET_WORTH_TEST_URL: url,
        NET_WORTH_TEST_TIME: clock,
        NET_WORTH_TEST_BASELINE: version === 'baseline' ? '1' : '0',
        NET_WORTH_TEST_OUTPUT: '.superpowers/07-' + version,
      },
    })
    console.log(version, stdout)
  })
}
