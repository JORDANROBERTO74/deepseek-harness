// @vitest-environment jsdom
/** Electron frame picker control: injection, report routing, navigation, and cleanup. */
import { afterEach, expect, it, vi } from 'vitest'
import { electronFixture } from './electron-harness.client.ts'
import { REPORT_PREFIX } from '../src/client/picker/picker-guest.ts'

const cleanups: { dispose(): Promise<void> }[] = []
const TARGET = { kind: 'https' as const, url: 'https://example.test/', title: 'Example' }

afterEach(async () => {
  await Promise.all(cleanups.splice(0).map(value => value.dispose()))
})

it('arms, reports, and routes a guest picker message to handlers', async () => {
  const h = electronFixture()
  cleanups.push(h)
  h.frame.loadUrl(TARGET)
  h.mount()
  const guest = await h.guest()
  guest.emit('dom-ready')
  const onReport = vi.fn()
  const onDisarmed = vi.fn()
  expect(h.frame.picker?.arm({ onReport, onDisarmed })).toBe('armed')
  expect(guest.executeJavaScript).toHaveBeenCalledTimes(1)
  const code = guest.executeJavaScript.mock.calls[0]![0]
  expect(code).toContain(REPORT_PREFIX)
  guest.emitConsole(REPORT_PREFIX + JSON.stringify({ selector: '#save', tag: 'button', text: 'Save' }))
  expect(onReport).toHaveBeenCalledWith({ selector: '#save', tag: 'button', text: 'Save' })
  await h.dispose()
})

it('disarms on guest cancellation and rejects malformed messages', async () => {
  const h = electronFixture()
  cleanups.push(h)
  h.frame.loadUrl(TARGET)
  h.mount()
  const guest = await h.guest()
  guest.emit('dom-ready')
  const onReport = vi.fn()
  const onDisarmed = vi.fn()
  h.frame.picker?.arm({ onReport, onDisarmed })
  guest.emitConsole(REPORT_PREFIX + '{bad')
  expect(onReport).not.toHaveBeenCalled()
  expect(onDisarmed).not.toHaveBeenCalled()
  guest.emitConsole(REPORT_PREFIX + JSON.stringify({ selector: 'div', tag: 'div', text: 'x' }))
  expect(onReport).toHaveBeenCalledTimes(1)
  guest.emitConsole('__dsh-picker-cancel__:{}')
  expect(onDisarmed).toHaveBeenCalledWith('escape')
  await h.dispose()
})

it('disarms and reports navigation without an active picker silently', async () => {
  const h = electronFixture()
  cleanups.push(h)
  h.frame.loadUrl(TARGET)
  h.mount()
  const guest = await h.guest()
  guest.emit('dom-ready')
  const onDisarmed = vi.fn()
  h.frame.picker?.arm({ onReport: vi.fn(), onDisarmed })
  guest.emit('did-navigate')
  expect(onDisarmed).toHaveBeenCalledWith('navigation')
  await h.dispose()
})

it('is unavailable before a guest document is ready and tolerates injection failure', async () => {
  const h = electronFixture()
  cleanups.push(h)
  expect(h.frame.picker?.arm({ onReport: vi.fn(), onDisarmed: vi.fn() })).toBe('unavailable')
  h.frame.loadUrl(TARGET)
  h.mount()
  const guest = await h.guest()
  guest.emit('dom-ready')
  guest.executeJavaScript.mockRejectedValueOnce(new Error('injection failed'))
  const onDisarmed = vi.fn()
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  expect(h.frame.picker?.arm({ onReport: vi.fn(), onDisarmed })).toBe('armed')
  await vi.waitFor(() => { expect(onDisarmed).toHaveBeenCalledWith('guest-lost') })
  warn.mockRestore()
  await h.dispose()
})
