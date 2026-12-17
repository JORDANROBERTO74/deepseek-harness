// @vitest-environment jsdom
/** Pure picker helpers: selector, description bounds, serialization, and guest report parsing. */
import { afterEach, describe, expect, it } from 'vitest'
import {
  MAX_CLASSES,
  MAX_TEXT_LENGTH,
  PICKER_CHROME_ATTRIBUTE,
  STYLE_ALLOWLIST,
  cssSelectorFor,
  describeElement,
  isPickerChrome,
  isSelectable,
  serializeForPrompt,
} from '../src/client/picker/picker.ts'
import {
  CANCEL_PREFIX,
  MAX_REPORT_LENGTH,
  REPORT_PREFIX,
  buildInjection,
  buildTeardown,
  isCancelMessage,
  parseReport,
} from '../src/client/picker/picker-guest.ts'

const REPORT = {
  selector: '#main', tag: 'button', id: 'main', role: 'button', ariaLabel: 'Save',
  classes: ['primary', 'large'], text: 'Save now',
  box: { width: 120, height: 32, x: 10, y: 20 },
  styles: { color: 'rgb(0, 0, 0)', fontSize: '14px' },
}

afterEach(() => { document.body.innerHTML = '' })

describe('picker helpers', () => {
  it('prefers a unique id, then a stable data attribute, then an ancestor path', () => {
    document.body.innerHTML = '<section id="panel"><div data-testid="row"><button class="go">Go</button></div></section>'
    const button = document.querySelector('button')!
    expect(cssSelectorFor(button)).toContain('nth-of-type')
    expect(cssSelectorFor(document.querySelector('[data-testid="row"]')!)).toBe('div[data-testid="row"]')
    expect(cssSelectorFor(document.querySelector('#panel')!)).toBe('#panel')
  })

  it('bounds text, classes, and allowlisted styles', () => {
    document.body.innerHTML = `<button class="${Array.from({ length: 12 }, (_, i) => `c${String(i)}`).join(' ')}">${'x'.repeat(400)}</button>`
    const button = document.querySelector('button')!
    const report = describeElement(button)
    expect(report.text).toHaveLength(MAX_TEXT_LENGTH)
    expect(report.classes).toHaveLength(MAX_CLASSES)
    expect(Object.keys(report.styles ?? {}).every(name => (STYLE_ALLOWLIST as readonly string[]).includes(name))).toBe(true)
    expect(report.tag).toBe('button')
  })

  it('excludes its own overlay chrome from selection', () => {
    document.body.innerHTML = `<div ${PICKER_CHROME_ATTRIBUTE}><span id="label">x</span></div><button id="ok">ok</button>`
    expect(isPickerChrome(document.getElementById('label')!)).toBe(true)
    expect(isSelectable(document.getElementById('ok')!)).toBe(true)
    expect(isSelectable(document.documentElement)).toBe(false)
  })

  it('serializes every present optional line with the @elemento-app marker', () => {
    const block = serializeForPrompt(REPORT)
    expect(block.split('\n')[0]).toBe('@elemento-app')
    expect(block).toContain('selector: #main')
    expect(block).toContain('tag: button')
    expect(block).toContain('id: main')
    expect(block).toContain('role: button')
    expect(block).toContain('aria-label: Save')
    expect(block).toContain('classes: primary large')
    expect(block).toContain('text: Save now')
    expect(block).toContain('box: 120x32 at (10, 20)')
    expect(block).toContain('styles: color: rgb(0, 0, 0); fontSize: 14px')
  })

  it('omits absent optional fields and supports a custom marker', () => {
    const block = serializeForPrompt({ selector: 'div > p', tag: 'p' }, '@elemento')
    expect(block).toBe('@elemento\nselector: div > p\ntag: p')
  })
})

describe('picker guest script and report parser', () => {
  it('builds an injection string with capture listeners, overlay, and report prefix', () => {
    const code = buildInjection()
    expect(code).toContain(REPORT_PREFIX)
    expect(code).toContain(CANCEL_PREFIX)
    expect(code).toContain('addEventListener(\'click\', onClick, true)')
    expect(code).toContain('addEventListener(\'keydown\', onKey, true)')
    expect(code).toContain('#4d6bfe')
    expect(code).toContain('window.__dshPickerCancel')
    expect(code).not.toContain('eval(')
    expect(buildTeardown()).toContain('window.__dshPickerCancel')
  })

  it('parses a valid report and rejects malformed or foreign messages', () => {
    expect(parseReport(REPORT_PREFIX + JSON.stringify(REPORT))).toEqual(REPORT)
    expect(parseReport('other: ' + JSON.stringify(REPORT))).toBeUndefined()
    expect(parseReport(REPORT_PREFIX + '{bad')).toBeUndefined()
    expect(parseReport(REPORT_PREFIX + JSON.stringify({ tag: 'button' }))).toBeUndefined()
    expect(parseReport(REPORT_PREFIX + 'x'.repeat(MAX_REPORT_LENGTH))).toBeUndefined()
    expect(parseReport(REPORT_PREFIX + JSON.stringify({ selector: 'a', tag: 'a', text: 5 }))).toEqual({ selector: 'a', tag: 'a' })
  })

  it('recognizes cancellation messages only with its prefix', () => {
    expect(isCancelMessage(CANCEL_PREFIX + '{}')).toBe(true)
    expect(isCancelMessage(REPORT_PREFIX + '{}')).toBe(false)
  })
})
