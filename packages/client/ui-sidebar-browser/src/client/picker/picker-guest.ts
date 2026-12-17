/** Code injected into a Browser webview guest, plus the report-channel parser. */
import type { PickerBox, PickerReport } from './picker.ts'

/** Console prefix of a picker report message emitted by the guest. */
export const REPORT_PREFIX = '__dsh-picker-report__:'

/** Console prefix of a picker cancellation message emitted by the guest. */
export const CANCEL_PREFIX = '__dsh-picker-cancel__:'

/** Maximum serialized report message length accepted from a guest. */
export const MAX_REPORT_LENGTH = 16_384

/**
 * Build the self-contained guest script that installs pointer overlay and
 * capture listeners, reports the clicked element by console message, and
 * stays armed until Escape or the injected cancel handle is called.
 * @returns JavaScript source safe to pass to `webview.executeJavaScript`.
 */
export function buildInjection(): string {
  return `(() => {
  const PREFIX = ${JSON.stringify(REPORT_PREFIX)};
  const CANCEL = ${JSON.stringify(CANCEL_PREFIX)};
  const CHROME = ${JSON.stringify('data-dsh-picker-ui')};
  const STYLE_ALLOWLIST = ${JSON.stringify([
    'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'color', 'backgroundColor', 'border',
    'borderRadius', 'padding', 'margin', 'display', 'gap', 'flexDirection', 'justifyContent',
    'alignItems', 'textAlign',
  ])};
  const STABLE_DATA = ${JSON.stringify(['data-testid', 'data-test-id', 'data-test', 'data-cy', 'data-qa'])};
  const MAX_TEXT = ${String(200)};
  const MAX_CLASSES = ${String(8)};
  if (window.__dshPickerCancel) { try { window.__dshPickerCancel(); } catch {} }
  const overlay = document.createElement('div');
  overlay.setAttribute(CHROME, '');
  overlay.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;outline:2px solid #4d6bfe;background:rgba(77,107,254,0.12);border:2px solid #4d6bfe;border-radius:2px;box-sizing:border-box;';
  const label = document.createElement('div');
  label.setAttribute(CHROME, '');
  label.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;padding:2px 6px;font:12px/16px sans-serif;color:#fff;background:#4d6bfe;border-radius:2px;';
  let current = null;
  let frame = 0;
  const collapse = value => value.replace(/\\s+/g, ' ').trim();
  const isChrome = node => node && node.closest ? node.closest('[' + CHROME + ']') !== null : false;
  const nthOfType = element => {
    let index = 1;
    let sibling = element.previousElementSibling;
    while (sibling) { if (sibling.tagName === element.tagName) index++; sibling = sibling.previousElementSibling; }
    return element.tagName.toLowerCase() + ':nth-of-type(' + index + ')';
  };
  const uniqueId = id => {
    try { return document.querySelectorAll('#' + CSS.escape(id)).length === 1; } catch { return false; }
  };
  const selectorFor = element => {
    if (element.id && uniqueId(element.id)) return '#' + CSS.escape(element.id);
    for (const name of STABLE_DATA) {
      const value = element.getAttribute(name);
      if (value && !/[\\]\\n\\r"]/.test(value)) {
        const selector = element.tagName.toLowerCase() + '[' + name + '="' + value + '"]';
        try { if (document.querySelectorAll(selector).length === 1) return selector; } catch {}
      }
    }
    const parts = [];
    let cur = element;
    while (cur && cur.tagName !== 'HTML') {
      if (cur.tagName === 'BODY') { parts.unshift('body'); break; }
      if (cur.id && uniqueId(cur.id)) { parts.unshift('#' + CSS.escape(cur.id)); break; }
      parts.unshift(nthOfType(cur));
      cur = cur.parentElement;
    }
    return parts.join(' > ');
  };
  const describe = element => {
    const rect = element.getBoundingClientRect();
    const computed = getComputedStyle(element);
    const styles = {};
    for (const name of STYLE_ALLOWLIST) {
      const value = computed.getPropertyValue(name.replace(/[A-Z]/g, c => '-' + c.toLowerCase()));
      if (value) styles[name] = value;
    }
    const classes = collapse('' + (element.getAttribute('class') || '')).split(' ').filter(Boolean).slice(0, MAX_CLASSES);
    const text = collapse('' + (element.textContent || '')).slice(0, MAX_TEXT);
    const report = { selector: selectorFor(element), tag: element.tagName.toLowerCase() };
    if (element.id) report.id = element.id;
    const role = element.getAttribute('role');
    if (role) report.role = role;
    const aria = element.getAttribute('aria-label');
    if (aria) report.ariaLabel = aria;
    if (classes.length) report.classes = classes;
    if (text) report.text = text;
    if (rect.width || rect.height) report.box = { width: Math.round(rect.width), height: Math.round(rect.height), x: Math.round(rect.left), y: Math.round(rect.top) };
    if (Object.keys(styles).length) report.styles = styles;
    return report;
  };
  const place = element => {
    const rect = element.getBoundingClientRect();
    overlay.style.left = rect.left + 'px';
    overlay.style.top = rect.top + 'px';
    overlay.style.width = rect.width + 'px';
    overlay.style.height = rect.height + 'px';
    label.textContent = element.tagName.toLowerCase();
    label.style.left = Math.max(0, rect.left) + 'px';
    label.style.top = Math.max(0, rect.top - 20) + 'px';
    if (!overlay.isConnected) document.documentElement.append(overlay, label);
  };
  const pointerTarget = event => {
    const node = document.elementFromPoint(event.clientX, event.clientY);
    if (!node || isChrome(node) || node.tagName === 'HTML') return null;
    return node;
  };
  const onMove = event => {
    const next = pointerTarget(event);
    current = next;
    cancelAnimationFrame(frame);
    if (next) frame = requestAnimationFrame(() => place(next));
    else { overlay.remove(); label.remove(); }
  };
  const onClick = event => {
    const node = current || pointerTarget(event);
    if (!node || isChrome(node)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    console.info(PREFIX + JSON.stringify(describe(node)));
  };
  const onKey = event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    cancel();
  };
  const cancel = () => {
    document.removeEventListener('pointermove', onMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
    overlay.remove();
    label.remove();
    current = null;
    cancelAnimationFrame(frame);
    window.__dshPickerCancel = undefined;
    console.info(CANCEL + JSON.stringify({ reason: 'escape' }));
  };
  window.__dshPickerCancel = cancel;
  document.addEventListener('pointermove', onMove, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);
  return true;
})()`
}

/**
 * Build the guest snippet that cancels a picker installed by {@link buildInjection}.
 * @returns JavaScript source safe to pass to `webview.executeJavaScript`.
 */
export function buildTeardown(): string {
  return '(() => { if (window.__dshPickerCancel) window.__dshPickerCancel(); })()'
}

function isBox(value: unknown): value is PickerBox {
  if (typeof value !== 'object' || value === null) return false
  const box = value as Record<string, unknown>
  return typeof box.width === 'number' && typeof box.height === 'number'
    && typeof box.x === 'number' && typeof box.y === 'number'
}

function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every(entry => typeof entry === 'string')
}

function isStyleRecord(value: unknown): value is Readonly<Record<string, string>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  return Object.entries(value).every(([, entry]) => typeof entry === 'string')
}

/**
 * Parse one guest console message into a validated picker report.
 * Unknown, malformed, or oversized messages return undefined.
 * @param message - console message text received from the webview.
 * @returns the validated report, or undefined for every other message.
 */
export function parseReport(message: string): PickerReport | undefined {
  if (!message.startsWith(REPORT_PREFIX) || message.length > MAX_REPORT_LENGTH) return undefined
  let value: unknown
  try {
    value = JSON.parse(message.slice(REPORT_PREFIX.length))
  } catch {
    return undefined
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const record = value as Record<string, unknown>
  if (typeof record.selector !== 'string' || typeof record.tag !== 'string') return undefined
  const report: PickerReport = {
    selector: record.selector,
    tag: record.tag,
    ...(typeof record.id === 'string' ? { id: record.id } : {}),
    ...(typeof record.role === 'string' ? { role: record.role } : {}),
    ...(typeof record.ariaLabel === 'string' ? { ariaLabel: record.ariaLabel } : {}),
    ...(isStringArray(record.classes) ? { classes: record.classes } : {}),
    ...(typeof record.text === 'string' ? { text: record.text } : {}),
    ...(isBox(record.box) ? { box: record.box } : {}),
    ...(isStyleRecord(record.styles) ? { styles: record.styles } : {}),
  }
  return report
}

/**
 * Detect a guest cancellation message.
 * @param message - console message text received from the webview.
 * @returns true when the guest reported that the picker was cancelled.
 */
export function isCancelMessage(message: string): boolean {
  return message.startsWith(CANCEL_PREFIX) && message.length <= 512
}
