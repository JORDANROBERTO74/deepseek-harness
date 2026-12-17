/** Pure element-description helpers shared by the picker's guest script and the host renderer. */

/** Element kinds the picker never selects: its own overlay chrome. */
export const PICKER_CHROME_ATTRIBUTE = 'data-dsh-picker-ui'

/** Text limit for the serialized element's text content. */
export const MAX_TEXT_LENGTH = 200

/** Class-name limit for the serialized element's class list. */
export const MAX_CLASSES = 8

/** Maximum class attribute characters read from the page. */
export const MAX_CLASS_ATTRIBUTE_LENGTH = 512

/** Allowlisted computed-style properties carried into the prompt block. */
export const STYLE_ALLOWLIST = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'color',
  'backgroundColor',
  'border',
  'borderRadius',
  'padding',
  'margin',
  'display',
  'gap',
  'flexDirection',
  'justifyContent',
  'alignItems',
  'textAlign',
] as const

/** Attributes whose values are stable enough to anchor a selector before ancestor paths. */
const STABLE_DATA_ATTRIBUTES = ['data-testid', 'data-test-id', 'data-test', 'data-cy', 'data-qa'] as const

/** An element box in viewport CSS pixels. */
export interface PickerBox {
  readonly width: number
  readonly height: number
  readonly x: number
  readonly y: number
}

/** Description of the element the user pointed at in a Browser page. */
export interface PickerReport {
  readonly selector: string
  readonly tag: string
  readonly id?: string
  readonly role?: string
  readonly ariaLabel?: string
  readonly classes?: readonly string[]
  readonly text?: string
  readonly box?: PickerBox
  readonly styles?: Readonly<Record<string, string>>
}

/**
 * Determine whether a node is picker overlay chrome that cannot be selected.
 * @param node - node under the pointer or in the ancestor chain.
 * @returns true when the node belongs to the picker overlay or label.
 */
export function isPickerChrome(node: Node): boolean {
  const element = node.nodeType === 1 ? node as Element : node.parentElement
  return element !== null && element.closest(`[${PICKER_CHROME_ATTRIBUTE}]`) !== null
}

/**
 * Determine whether an element is a valid picker target.
 * @param element - element under the pointer.
 * @returns true for selectable document elements outside picker chrome.
 */
export function isSelectable(element: Element): boolean {
  return !isPickerChrome(element) && element.tagName !== 'HTML'
}

function escapeIdent(value: string): string {
  if (typeof CSS === 'object' && typeof CSS.escape === 'function') return CSS.escape(value)
  return value.replace(/([^a-zA-Z0-9_-])/g, '\\$1')
}

function isUniqueId(id: string): boolean {
  try {
    return document.querySelectorAll(`#${escapeIdent(id)}`).length === 1
  } catch {
    return false
  }
}

function nthOfType(element: Element): string {
  let index = 1
  let sibling = element.previousElementSibling
  while (sibling !== null) {
    if (sibling.tagName === element.tagName) index++
    sibling = sibling.previousElementSibling
  }
  return `${element.tagName.toLowerCase()}:nth-of-type(${String(index)})`
}

function pathSelector(element: Element): string {
  const parts: string[] = []
  let current: Element | null = element
  while (current !== null && current.tagName !== 'HTML') {
    if (current.tagName === 'BODY') {
      parts.unshift('body')
      break
    }
    const id = current.id
    if (id !== '' && isUniqueId(id)) {
      parts.unshift(`#${escapeIdent(id)}`)
      return parts.join(' > ')
    }
    parts.unshift(nthOfType(current))
    current = current.parentElement
  }
  return parts.join(' > ')
}

/**
 * Build a CSS selector for an element, preferring a unique id, then a stable
 * test-data attribute, then an ancestor path.
 * @param element - element to locate.
 * @returns a selector that resolves back to the element in the page.
 */
export function cssSelectorFor(element: Element): string {
  if (element.id !== '' && isUniqueId(element.id)) return `#${escapeIdent(element.id)}`
  for (const name of STABLE_DATA_ATTRIBUTES) {
    const value = element.getAttribute(name)
    if (value !== null && value !== '' && !/[\]\n\r"]/.test(value)) {
      const selector = `${element.tagName.toLowerCase()}[${name}="${value}"]`
      try {
        if (document.querySelectorAll(selector).length === 1) return selector
      } catch {
        continue
      }
    }
  }
  return pathSelector(element)
}

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function classNamesOf(element: Element): readonly string[] | undefined {
  const raw = element.getAttribute('class')
  if (raw === null || raw === '') return undefined
  const names = collapseWhitespace(raw.slice(0, MAX_CLASS_ATTRIBUTE_LENGTH)).split(' ').filter(Boolean)
  if (names.length === 0) return undefined
  return names.slice(0, MAX_CLASSES)
}

function stylesOf(element: Element): Readonly<Record<string, string>> | undefined {
  if (typeof getComputedStyle !== 'function') return undefined
  const computed = getComputedStyle(element)
  const styles: Record<string, string> = {}
  for (const name of STYLE_ALLOWLIST) {
    const value = computed.getPropertyValue(name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`))
    if (value !== '') styles[name] = value
  }
  return Object.keys(styles).length === 0 ? undefined : styles
}

/**
 * Describe a page element for the composer's context block.
 * @param element - selected element.
 * @returns stable description with bounded sizes.
 */
export function describeElement(element: Element): PickerReport {
  const textContent = collapseWhitespace(element.textContent)
  const selector = cssSelectorFor(element)
  const id = element.id
  const role = element.getAttribute('role') ?? undefined
  const ariaLabel = element.getAttribute('aria-label') ?? undefined
  const classes = classNamesOf(element)
  const rect = element.getBoundingClientRect()
  const box: PickerBox = {
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    x: Math.round(rect.left),
    y: Math.round(rect.top),
  }
  const styles = stylesOf(element)
  return {
    selector,
    tag: element.tagName.toLowerCase(),
    ...(id !== '' ? { id } : {}),
    ...(role !== undefined && role !== '' ? { role } : {}),
    ...(ariaLabel !== undefined && ariaLabel !== '' ? { ariaLabel } : {}),
    ...(classes !== undefined ? { classes } : {}),
    ...(textContent !== '' ? { text: textContent.slice(0, MAX_TEXT_LENGTH) } : {}),
    ...(box.width > 0 || box.height > 0 ? { box } : {}),
    ...(styles !== undefined ? { styles } : {}),
  }
}

function styleLine(styles: Readonly<Record<string, string>>): string {
  return `styles: ${Object.entries(styles).map(([name, value]) => `${name}: ${value}`).join('; ')}`
}

/**
 * Serialize a report into the prompt-ready block inserted in the composer.
 * @param report - element description.
 * @param marker - first-line marker; defaults to `@elemento-app`.
 * @returns the block without a trailing separator.
 */
export function serializeForPrompt(report: PickerReport, marker = '@elemento-app'): string {
  const lines = [marker, `selector: ${report.selector}`, `tag: ${report.tag}`]
  if (report.id !== undefined) lines.push(`id: ${report.id}`)
  if (report.role !== undefined) lines.push(`role: ${report.role}`)
  if (report.ariaLabel !== undefined) lines.push(`aria-label: ${report.ariaLabel}`)
  if (report.classes !== undefined && report.classes.length > 0) lines.push(`classes: ${report.classes.join(' ')}`)
  if (report.text !== undefined) lines.push(`text: ${report.text}`)
  if (report.box !== undefined) {
    lines.push(`box: ${String(report.box.width)}x${String(report.box.height)} at (${String(report.box.x)}, ${String(report.box.y)})`)
  }
  if (report.styles !== undefined && Object.keys(report.styles).length > 0) lines.push(styleLine(report.styles))
  return lines.join('\n')
}
