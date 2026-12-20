/** Writes only on change, so per-frame HUD updates don't trigger layout. */
export function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text
}

export function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`
}
