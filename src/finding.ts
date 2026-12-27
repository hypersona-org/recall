// What the person searches and filters by, kept while Recall is open, so the list and the board show the same tasks and
// a visit to a project does not lose it.
import { ref } from 'vue'
import { noFilters, type Filters } from './find'

export const words = ref('')
export const filters = ref<Filters>(noFilters())
