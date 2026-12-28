/** Whether a key press belongs to a field, or to a shortcut of the browser, and not to the page. */
export function typing(event: Pick<KeyboardEvent, 'target' | 'metaKey' | 'ctrlKey' | 'altKey'>): boolean {
  if (event.metaKey || event.ctrlKey || event.altKey) return true
  const target = event.target as Partial<HTMLElement> | null
  return !!target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '')
}
