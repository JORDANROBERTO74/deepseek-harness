/** Per-tab host-side state for the Browser element picker. */
import type { PickerReport } from './picker.ts'

/** Outcome of asking a tab to arm its picker. */
export type PickerArmResult = 'armed' | 'unavailable'

/** Callbacks a mounted Browser body supplies for one tab's picker. */
export interface PickerHandlers {
  readonly onReport: (report: PickerReport) => void
  readonly onDisarmed: (reason: 'escape' | 'navigation' | 'guest-lost') => void
}

/** Browser-frame operations that drive the in-page picker; absent when the carrier cannot script pages. */
export interface PickerFrameControl {
  arm(handlers: PickerHandlers): PickerArmResult
  disarm(): void
}
