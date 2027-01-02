// Whether the window is as narrow as a phone, for what is drawn differently there and not only smaller.
import { onMounted, onUnmounted, ref } from 'vue'

export function useNarrow() {
  const query = matchMedia('(max-width: 760px)')
  const narrow = ref(query.matches)
  const changed = () => { narrow.value = query.matches }
  onMounted(() => query.addEventListener('change', changed))
  onUnmounted(() => query.removeEventListener('change', changed))
  return narrow
}
