/** Writes only on change, so per-frame HUD updates don't trigger layout. */
export function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text
}

export function setLabel(element: HTMLElement, label: string): void {
  if (element.ariaLabel !== label) element.ariaLabel = label
}

export function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`
}

export function part(parent: HTMLElement, className: string, tag = 'span'): HTMLElement {
  const child = document.createElement(tag)
  child.className = className
  parent.append(child)
  return child
}

/** A HUD button that never takes focus: a focused one would also be clicked by Space, the pause key. */
export function hudButton(parent: HTMLElement, className: string): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = className
  button.tabIndex = -1

  button.addEventListener('mousedown', (event) => event.preventDefault())
  parent.append(button)
  return button
}
