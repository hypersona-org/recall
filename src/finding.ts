// What the person searches and filters by, kept while Recall is open, so the list, the board and the backlog show the
// same tasks and a visit to a project does not lose it.
import { ref } from 'vue'
import { noFilters, type Filters } from './find'
import type { Part } from './lanes'

export const words = ref('')
export const filters = ref<Filters>(noFilters())
/** The week the board shows, by its key: the one that runs until the person picks another, or `all`. */
export const week = ref<string>()
export const part = ref<Part>('all')
