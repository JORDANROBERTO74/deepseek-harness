/** Element reference source: chip label, reference insertion, and codec serialization. */
import { describe, expect, it, vi } from 'vitest'
import {
  ELEMENT_SOURCE, elementReference, elementReferenceLabel, elementTriggerSource, registerElementSource,
} from '../src/client/picker/element-source.ts'
import { serializeForPrompt } from '../src/client/picker/picker.ts'
import type { PickerReport } from '../src/client/picker/picker.ts'

const REPORT: PickerReport = {
  selector: '#save', tag: 'button', id: 'save', role: 'button', ariaLabel: 'Save',
  classes: ['primary', 'large'], text: 'Save changes',
  box: { width: 105, height: 22, x: 8, y: 80 },
  styles: { color: 'rgb(10, 20, 30)', fontSize: '14px' },
}

describe('element reference source', () => {
  it('prefers id, then first class, then clipped text, then role, then selector', () => {
    expect(elementReferenceLabel(REPORT)).toBe('button #save')
    expect(elementReferenceLabel({ selector: 'div > p', tag: 'p', classes: ['note'] })).toBe('p .note')
    expect(elementReferenceLabel({ selector: 'div > p', tag: 'p', text: 'Some text' })).toBe('p "Some text"')
    const long = elementReferenceLabel({ selector: 'div', tag: 'div', text: 'x'.repeat(40) })
    expect(long).toBe(`div "${'x'.repeat(24)}…"`)
    expect(elementReferenceLabel({ selector: 'div > p', tag: 'p', role: 'button' })).toBe('p button')
    expect(elementReferenceLabel({ selector: 'div > p', tag: 'p' })).toBe('p div > p')
    expect(elementReferenceLabel({ selector: '', tag: 'p' })).toBe('p')
    expect(elementReferenceLabel({ selector: 'div', tag: 'div', classes: [], text: '' })).toBe('div div')
  })

  it('projects the picker block as an atomic elemento chip', () => {
    const reference = elementReference(REPORT)
    expect(reference).toEqual({
      source: ELEMENT_SOURCE,
      ref: serializeForPrompt(REPORT),
      label: 'button #save',
      appearance: 'elemento',
      clipboardText: serializeForPrompt(REPORT),
    })
    expect(reference.ref).toBe('@elemento-app\nselector: #save\ntag: button\nid: save\nrole: button\naria-label: Save\nclasses: primary large\ntext: Save changes\nbox: 105x22 at (8, 80)\nstyles: color: rgb(10, 20, 30); fontSize: 14px')
  })

  it('serializes the model block unchanged through the codec and adds no candidates', async () => {
    const source = elementTriggerSource()
    expect(source.trigger).toBe('@')
    expect(source.name).toBe(ELEMENT_SOURCE)
    expect(source.showGroupTitle).toBe(false)
    expect(await source.candidates({} as never, {} as never)).toEqual([])
    expect(source.onPick({} as never)).toBeUndefined()
    const block = serializeForPrompt(REPORT)
    expect(source.codec?.clipboardText(block)).toBe(block)
    await expect(source.codec?.serialize(block, new AbortController().signal)).resolves.toBe(block)
    expect(source.openReference?.({} as never, { ref: block })).toBe(false)
  })

  it('registers the source on an injected trigger service and disposes it', () => {
    const dispose = vi.fn()
    const registerSource = vi.fn<(source: unknown) => () => void>(() => dispose)
    const effect = vi.fn((fn: () => (() => void) | undefined) => { fn() })
    const inject = vi.fn((_names: string[], callback: (scope: unknown) => void) => {
      callback({ inputTriggers: { registerSource }, effect })
    })
    registerElementSource({ inject } as never)
    expect(inject).toHaveBeenCalledWith(['inputTriggers'], expect.any(Function))
    expect(registerSource).toHaveBeenCalledTimes(1)
    expect(registerSource.mock.calls[0]![0]).toMatchObject({ name: ELEMENT_SOURCE, trigger: '@' })
  })
})
