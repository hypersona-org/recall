// Which day it is, for a screen that can stay open over midnight: a new week starts without opening Recall again.
import { onScopeDispose, ref } from 'vue'
import { dayOf } from './weeks'

/** Today as YYYY-MM-DD, looked at every minute for as long as the screen is there. */
export function useDay() {
  const today = ref(dayOf(new Date()))
  const minute = setInterval(() => { today.value = dayOf(new Date()) }, 60_000)
  onScopeDispose(() => clearInterval(minute))
  return today
}
