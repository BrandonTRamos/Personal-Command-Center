// What the iPhone build changes in index.html (vite.config.ts). The Web app's page is left as it is.
import { parse } from 'yaml'

/** The tags that tell a browser it can install the Web app to a home screen. Their files, in public/, are left out with `publicDir`. */
const HOME_SCREEN_TAG = /^ *<link rel="(?:manifest|icon|apple-touch-icon)"[^>]*>\n/gm

export function withoutHomeScreenTags(html: string): string {
  return html.replace(HOME_SCREEN_TAG, '')
}

/** Directives a page can't set for itself: browsers ignore them in a meta tag (CSP Level 3, section 3.3). */
const HEADER_ONLY = ['frame-ancestors', 'report-uri', 'sandbox']

interface CustomHttp {
  customHeaders?: { pattern?: string; headers?: { key?: string; value?: string }[] }[]
}

/**
 * The content security policy that hosting sends with every page of the live site (customHttp.yml), less what
 * only a header can set. The iPhone app's files are bundled, not hosted, so its page carries this itself.
 */
export function pagePolicy(customHttp: string): string {
  const { customHeaders = [] } = (parse(customHttp) ?? {}) as CustomHttp
  const value = customHeaders
    .find((rule) => rule.pattern === '**')
    ?.headers?.find((header) => header.key === 'Content-Security-Policy')?.value
  if (!value) throw new Error('customHttp.yml has no Content-Security-Policy for every page')
  return value
    .split(';')
    .map((directive) => directive.trim())
    .filter((directive) => directive && !HEADER_ONLY.includes(directive.split(/\s+/)[0]))
    .join('; ')
}

/** The page with the policy as its first tag after the character set, so it covers everything the page loads. */
export function withPolicy(html: string, policy: string): string {
  const charset = /<meta charset="[^"]*" \/>\n/.exec(html)
  if (!charset) throw new Error('index.html has no <meta charset> to put the policy after')
  const indent = /^ */.exec(html.slice(html.lastIndexOf('\n', charset.index) + 1))![0]
  const content = policy.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  const at = charset.index + charset[0].length
  return `${html.slice(0, at)}${indent}<meta http-equiv="Content-Security-Policy" content="${content}" />\n${html.slice(at)}`
}
