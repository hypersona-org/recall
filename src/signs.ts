// The sign and the colour of what happened, on the timeline and on a project.
import type { IconName } from './Icon.vue'
import type { Sort } from './timeline'

export const SIGNS: Record<Sort, [IconName, string]> = {
  ask: ['ask', 'amber'], answer: ['reply', 'violet'], decision: ['check', 'violet'], result: ['save', 'violet'], failed: ['close', 'rose'], approved: ['check', 'green'],
  back: ['reply', 'amber'], done: ['check', 'green'], comment: ['chat', 'sky'], memory: ['memory', 'rose'], added: ['plus', 'violet'],
}
