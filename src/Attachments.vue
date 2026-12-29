<script setup lang="ts">
// What came with a question, a result or a task: its pictures, a way to let Recall see them when it may not yet, and its
// other links as rows. The slot is the place to answer, which stands beside a picture that is open.
import { onBeforeUnmount, ref, watch } from 'vue'
import Icon from './Icon.vue'
import LinkRows from './LinkRows.vue'
import PictureViewer from './PictureViewer.vue'
import Pictures from './Pictures.vue'
import { useAttached } from './attached'
import type { Named } from './markdown'
import { allowMore, type Board } from './store'

const props = defineProps<{ board: Board, links: Named[], text: string, title: string, from?: string, what: 'question' | 'result' | 'task' }>()
defineEmits<{ task: [string] }>()
/** The picture that is open, by its place. */
const open = defineModel<number | undefined>('open')
const { pictures, links: rest, closed, waiting, again } = useAttached(props.board, () => props.links, () => props.text)
// The page hides its own place to answer while a picture is open, so without pictures nothing is open.
watch(() => pictures.value.length, (some) => { if (!some) open.value = undefined })
onBeforeUnmount(() => { open.value = undefined })
/** Opens the picture that a link in the text names. Its address leads to a file that only opens with access. */
function follow(event: MouseEvent) {
  const href = (event.target as HTMLElement).closest('a')?.href
  const at = pictures.value.findIndex((p) => p.iri === href)
  if (at < 0) return
  event.preventDefault()
  open.value = at
}
defineExpose({ follow })
const asking = ref(false)
const allow = async () => { asking.value = true; await allowMore(props.board).catch(() => { asking.value = false }) }
</script>

<template>
  <div class="attachments">
    <Pictures v-if="pictures.length" :pictures="pictures" @open="open = $event" @again="again" />
    <div v-if="waiting" class="closed" role="status">
      <span class="tile"><Icon name="picture" :size="22" /></span>
      <span class="grow"><b>What came with this {{ what }} can’t be loaded right now</b><span>Recall tries again when the connection is back.</span></span>
      <button type="button" class="ghost" @click="again">Try again</button>
    </div>
    <div v-if="closed" class="closed">
      <span class="tile"><Icon name="picture" :size="22" /></span>
      <span class="grow"><b>There may be pictures with this {{ what }}</b><span>Recall can’t open {{ closed === 1 ? 'one' : closed }} of the things attached. You have not let it see pictures yet.</span></span>
      <button type="button" class="ghost" :disabled="asking" @click="allow">Let Recall see pictures</button>
    </div>
    <LinkRows :board="board" :links="rest" @task="$emit('task', $event)" />
    <PictureViewer v-if="open !== undefined && pictures.length" :pictures="pictures" :start="open" :title="title" :from="from" @close="open = undefined" @again="again"><template v-if="$slots.default" #default><slot></slot></template></PictureViewer>
  </div>
</template>

<style scoped>
.attachments { display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; }
.attachments:not(:has(> *)) { display: none; }
.closed { display: flex; flex-wrap: wrap; gap: 12px 16px; align-items: center; padding: 16px; border: 1px solid #dcd4f5; border-radius: 12px; background: var(--tint); }
.closed .grow { flex: 1 1 240px; display: grid; } .closed .grow span { font-size: 13.5px; line-height: 20px; color: var(--muted); }
.tile { width: 44px; height: 44px; border-radius: 11px; display: grid; place-items: center; background: var(--card); color: var(--violet); }
@media (max-width: 760px) { .closed .ghost { width: 100%; height: 44px; } }
</style>
