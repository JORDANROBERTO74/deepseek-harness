/** Composer reference source and chip projection for picked page elements. */
import type { ReferenceInsert } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { InputTriggerSource } from '@deepseek-ai/dsh-client-ui-input-trigger/client'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-input-trigger/client'
import { serializeForPrompt } from './picker.ts'
import type { PickerReport } from './picker.ts'

/** Reference source name of one picked page element. */
export const ELEMENT_SOURCE = 'elemento'

/** Element chip reference fields carried to the composer's reference insertion. */
export type ElementReference = ReferenceInsert

const MAX_LABEL_TEXT = 24

/**
 * Short display label of a picked element: tag with id, first class, or
 * clipped text, falling back to the bare tag.
 * @param report - element description.
 * @returns one-line chip label.
 */
export function elementReferenceLabel(report: PickerReport): string {
  const base = report.tag.toLowerCase()
  if (report.id !== undefined && report.id !== '') return `${base} #${report.id}`
  const firstClass = report.classes?.[0]
  if (firstClass !== undefined && firstClass !== '') return `${base} .${firstClass}`
  const text = report.text?.trim() ?? ''
  if (text !== '') return `${base} "${text.length > MAX_LABEL_TEXT ? `${text.slice(0, MAX_LABEL_TEXT)}…` : text}"`
  const named = report.role ?? report.ariaLabel
  if (named !== undefined && named !== '') return `${base} ${named}`
  return report.selector !== '' ? `${base} ${report.selector}` : base
}

/**
 * Project a picked element as an atomic composer reference chip. The prompt
 * serialization is the same `@elemento-app` block the text-only insertion produced.
 * @param report - element description.
 * @returns reference insertion for the composer.
 */
export function elementReference(report: PickerReport): ReferenceInsert {
  const block = serializeForPrompt(report)
  return {
    source: ELEMENT_SOURCE,
    ref: block,
    label: elementReferenceLabel(report),
    appearance: 'elemento',
    clipboardText: block,
  }
}

/**
 * Trigger source that only owns the element chip's reference codec: it adds
 * no completion candidates and opens no preview.
 * @returns the input-trigger source.
 */
export function elementTriggerSource(): InputTriggerSource {
  return {
    trigger: '@',
    name: ELEMENT_SOURCE,
    showGroupTitle: false,
    candidates: () => Promise.resolve([]),
    onPick: () => undefined,
    codec: {
      clipboardText: ref => ref,
      serialize: ref => Promise.resolve(ref),
    },
    openReference: () => false,
  }
}

/**
 * Register the element reference source on the trigger service when that
 * service is present in the composition.
 * @param ctx - plugin context whose effect owns the registration.
 */
export function registerElementSource(ctx: Context): void {
  ctx.inject(['inputTriggers'], (scope) => {
    scope.effect(() => scope.inputTriggers.registerSource(elementTriggerSource()), 'ui-sidebar-browser: element source')
  })
}
