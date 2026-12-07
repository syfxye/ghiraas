/** Decide whether to render the 3D scene or the 2D illustration. */
export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function isLowEndDevice(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return true;
  if (nav.deviceMemory && nav.deviceMemory <= 2) return true;
  if (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) return true;
  return false;
}

export function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function shouldUse3D(pref: 'auto' | '3d' | '2d', effects: 'full' | 'reduced' | 'off'): boolean {
  if (pref === '2d' || effects === 'off') return false;
  if (!webglAvailable()) return false;
  if (pref === '3d') return true;
  return !isLowEndDevice();
}

export function haptic(enabled: boolean, ms = 8) {
  // browsers refuse vibration before a real user gesture; skip instead of logging an intervention
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  if (activation && !activation.hasBeenActive) return;
  if (enabled && 'vibrate' in navigator) {
    try {
      navigator.vibrate(ms);
    } catch {
      /* not supported */
    }
  }
}
