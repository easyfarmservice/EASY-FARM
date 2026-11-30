/**
 * Haptic feedback completely disabled per user preference.
 * Functions are safe no-ops to guarantee zero vibrations across all screens and components.
 */

export async function triggerLightHaptic(): Promise<void> {}
export async function triggerMediumHaptic(): Promise<void> {}
export async function triggerSuccessHaptic(): Promise<void> {}
export async function triggerWarningHaptic(): Promise<void> {}
export async function triggerSelectionHaptic(): Promise<void> {}
