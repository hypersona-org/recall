// The task that is open beside the page. The board, the list and the search open one, and the page draws it, so there is
// never more than one.
import { ref } from 'vue'

export const opened = ref<string>()
