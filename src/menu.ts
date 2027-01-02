// What a menu under a button has in common: it opens on what is on, the arrows walk through it, and Escape, a press
// beside it or a choice closes it and gives the focus back to its button.
import { nextTick, onMounted, onUnmounted, ref } from 'vue'

export function useMenu() {
  const open = ref(false)
  const root = ref<HTMLElement>()
  const items = () => [...root.value?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []]
  const button = () => root.value?.querySelector<HTMLElement>('[aria-haspopup]')
  function close() {
    open.value = false
    button()?.focus({ preventScroll: true })
  }
  async function toggle() {
    open.value = !open.value
    if (!open.value) return
    await nextTick()
    ;(items().find((one) => one.getAttribute('aria-checked') === 'true') ?? items()[0])?.focus({ preventScroll: true })
  }
  function keys(event: KeyboardEvent) {
    if (!open.value) return
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (event.key === 'Escape') { event.stopPropagation(); close() } else if (step) {
      const all = items()
      all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]?.focus()
    } else return
    event.preventDefault()
  }
  const outside = (event: MouseEvent) => { if (!root.value?.contains(event.target as Node)) open.value = false }
  onMounted(() => addEventListener('click', outside))
  onUnmounted(() => removeEventListener('click', outside))
  return { open, root, close, toggle, keys }
}
