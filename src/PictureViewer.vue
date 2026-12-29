<script setup lang="ts">
// One picture as large as the window, with the others a key, a press or a swipe away, and beside it the place to answer.
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import Figma from './Figma.vue'
import Icon from './Icon.vue'
import { LOST, type Picture } from './pictures'
import { colour } from './store'

const props = defineProps<{ pictures: Picture[], start: number, title: string, from?: string }>()
const emit = defineEmits<{ close: [], again: [] }>()
/** The picture itself and not its place, as the others can still come in. */
const at = ref(props.pictures[props.start]?.iri)
const place = computed(() => Math.max(0, props.pictures.findIndex((p) => p.iri === at.value)))
const now = computed(() => props.pictures[place.value])
const full = ref(false)
watch(at, () => { full.value = false })
const step = (by: number) => { at.value = props.pictures[place.value + by]?.iri ?? at.value }

function key(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
  else if ((event.target as HTMLElement).closest?.('textarea, input') || event.metaKey || event.ctrlKey || event.altKey) return
  else if (event.key === 'ArrowRight') step(1)
  else if (event.key === 'ArrowLeft') step(-1)
  else return
  // The page behind has the same keys.
  event.stopPropagation()
  event.preventDefault()
}
const SWIPE = 48
let put: { x: number, y: number } | undefined
function touch({ touches }: TouchEvent) { const [one, two] = touches; put = one && !two && !full.value ? { x: one.clientX, y: one.clientY } : undefined }
function lift({ changedTouches: [one] }: TouchEvent) {
  if (!put || !one) return
  const [x, y] = [one.clientX - put.x, one.clientY - put.y]
  if (Math.abs(x) > SWIPE && Math.abs(x) > 2 * Math.abs(y)) step(x < 0 ? 1 : -1)
}

// The page behind is out of reach until this closes, and then gets the focus back where it was.
const page = document.getElementById('app')
const before = document.activeElement as HTMLElement | null
const closeButton = ref<HTMLButtonElement>()
onMounted(() => {
  addEventListener('keydown', key, true)
  if (page) page.inert = true
  closeButton.value?.focus({ preventScroll: true })
})
onUnmounted(() => {
  removeEventListener('keydown', key, true)
  if (page) page.inert = false
  if (before?.isConnected) before.focus({ preventScroll: true })
})
</script>

<template>
  <Teleport to="body">
    <div v-if="now" class="viewer" :class="{ alone: !$slots.default }" role="dialog" aria-modal="true" :aria-label="now.name">
      <section class="stage-side" aria-label="Picture">
        <header>
          <button ref="closeButton" type="button" class="round" aria-label="Close" @click="emit('close')"><Icon name="close" :size="20" /></button>
          <span class="title"><b>{{ now.name }}</b><span v-if="pictures.length > 1">{{ place + 1 }} of {{ pictures.length }}</span></span>
          <button v-if="now.url" type="button" class="bar" @click="full = !full">{{ full ? 'Fit' : 'Full size' }}</button>
          <a v-if="now.source" class="bar" :class="{ page: !now.source.figma }" :href="now.source.href" target="_blank" rel="noopener noreferrer" :aria-label="now.source.open"><Figma v-if="now.source.figma" /><Icon v-else name="out" :size="16" /><span class="long"><bdi>{{ now.source.open }}</bdi></span><span v-if="now.source.figma" class="brief">Figma</span></a>
        </header>
        <div class="stage" :class="{ full }" @touchstart.passive="touch" @touchend.passive="lift">
          <img v-if="now.url" :key="now.iri" :src="now.url" :alt="now.description ?? now.name" @click="full = !full" />
          <p v-else-if="now.lost" class="lost" role="status"><Icon name="picture" :size="28" /><span v-if="now.description">{{ now.description }}</span><span>{{ LOST[now.lost] }} <button v-if="now.lost === 'later'" type="button" class="link" @click="emit('again')">Try again</button></span></p>
        </div>
        <button v-if="place > 0" type="button" class="round side left" aria-label="Previous picture" @click="step(-1)"><Icon name="back" :size="22" /></button>
        <button v-if="place < pictures.length - 1" type="button" class="round side right" aria-label="Next picture" @click="step(1)"><Icon name="next" :size="22" /></button>
        <nav v-if="pictures.length > 1" aria-label="Pictures"><button v-for="p in pictures" :key="p.iri" type="button" :aria-current="p.iri === now.iri || undefined" :aria-label="p.name" :style="{ '--r': Math.min(3.2, Math.max(0.45, p.ratio)) }" @click="at = p.iri"><img v-if="p.url" :src="p.url" alt="" /><Icon v-else name="picture" :size="20" /></button></nav>
      </section>
      <aside v-if="$slots.default"><p v-if="from" class="who"><span class="face" :style="{ background: colour(from) }"></span><b>{{ from }}</b></p><h2>{{ title }}</h2><slot></slot></aside>
    </div>
  </Teleport>
</template>

<style scoped>
.viewer { position: fixed; inset: 0; z-index: 60; display: grid; grid-template-columns: minmax(0, 1fr) 376px; background: var(--deep); color: #f4f2fb; }
.viewer.alone { grid-template-columns: minmax(0, 1fr); }
.stage-side { position: relative; display: flex; flex-direction: column; min-width: 0; min-height: 0; }
header { flex: none; display: flex; align-items: center; gap: 12px; height: 72px; padding: 0 24px; }
.title { flex: 1; min-width: 0; display: flex; gap: 10px; align-items: baseline; font-size: 15px; line-height: 24px; }
.title b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .title span { flex: none; font-size: 13.5px; color: #b9b3d0; }
.bar { flex: none; display: inline-flex; gap: 6px; align-items: center; height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid rgb(255 255 255 / 0.2); background: none; color: inherit; font-weight: 600; text-decoration: none; cursor: pointer; }
.bar :deep(svg) { flex: none; }
/* Cut at its start: the end of a host says whose site it is. */
.bar.page { flex: 0 1 auto; min-width: 0; max-width: 45%; } .page .long { direction: rtl; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bar:hover, .round:hover { background: rgb(255 255 255 / 0.12); }
.round { flex: none; width: 40px; height: 40px; display: grid; place-items: center; border: 0; border-radius: 10px; background: none; color: inherit; cursor: pointer; }
.stage { flex: 1; min-height: 0; padding: 8px 80px 24px; display: grid; place-items: center; }
.stage img { max-width: 100%; max-height: 100%; min-height: 0; border-radius: 8px; cursor: zoom-in; }
.stage { grid-template-rows: minmax(0, 1fr); grid-template-columns: minmax(0, 1fr); }
.stage.full { display: block; overflow: auto; padding: 0; } .stage.full img { display: block; max-width: none; max-height: none; border-radius: 0; margin: auto; cursor: zoom-out; }
.side { position: absolute; top: calc(50% - 24px); width: 48px; height: 48px; border-radius: 50%; background: rgb(255 255 255 / 0.12); } .side:hover { background: rgb(255 255 255 / 0.22); }
.left { left: 16px; } .right { right: 16px; }
nav { flex: none; display: flex; justify-content: safe center; gap: 10px; padding: 0 24px 24px; overflow-x: auto; }
nav button { flex: none; height: 60px; aspect-ratio: var(--r); padding: 0; border: 2px solid transparent; border-radius: 8px; overflow: hidden; background: #fff; color: var(--muted); opacity: 0.6; cursor: pointer; }
nav button[aria-current] { opacity: 1; border-color: #b79bff; } nav img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top; }
nav svg { display: block; margin: auto; }
.lost { display: grid; justify-items: center; gap: 8px; max-width: 44ch; margin: 0; text-align: center; color: #d9d5e8; overflow-wrap: anywhere; } .lost .link { color: inherit; }
.round:focus-visible, .bar:focus-visible, nav button:focus-visible { outline: 3px solid #b79bff; outline-offset: 2px; }
aside { background: var(--card); color: var(--fg); padding: 24px; overflow-y: auto; display: flex; flex-direction: column; }
aside .who { display: flex; gap: 8px; align-items: center; margin: 0 0 14px; font-size: 15px; } aside .face { width: 28px; height: 28px; } aside b { font-weight: 600; }
aside h2 { margin: 0 0 20px; overflow-wrap: anywhere; } .brief { display: none; }
@media (max-width: 1000px) {
  aside .who { display: none; } aside h2 { margin: 0; padding: 14px 16px 2px; font-size: 15px; line-height: 22px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  aside :deep(.viewer-box) { border: 0; border-radius: 0; box-shadow: none; } .viewer { display: flex; flex-direction: column; } .stage-side { flex: 1; } aside { flex: none; padding: 0; border-radius: 18px 18px 0 0; max-height: 45dvh; } .stage { padding: 8px 64px 16px; } }
@media (max-width: 760px) {
  header { height: calc(env(safe-area-inset-top) + 60px); padding: env(safe-area-inset-top) 12px 0 8px; gap: 6px; }
  .title { flex-direction: column; gap: 0; } .title b { max-width: 100%; line-height: 20px; } .bar:not(.page) .long, .side { display: none; } .brief { display: inline; }
  header:has(.page) { flex-wrap: wrap; height: auto; padding-top: calc(env(safe-area-inset-top) + 10px); padding-bottom: 8px; } .bar.page { order: 1; flex: 1 0 100%; max-width: 100%; justify-content: center; margin-left: 4px; }
  .bar { padding: 0 12px; height: 38px; font-size: 13.5px; } .stage { padding: 4px 12px 14px; }
  nav { padding: 0 12px 14px; gap: 8px; } nav button { height: 46px; }
}
/* A low window, such as a phone held sideways: the picture gets the height. The arrows and a swipe turn to the others. */
@media (max-height: 500px) {
  header, header:has(.page) { flex-wrap: nowrap; height: 48px; gap: 8px; padding: 0 12px 0 calc(env(safe-area-inset-left) + 4px); } .title { flex-direction: row; gap: 8px; }
  .bar { height: 34px; padding: 0 10px; font-size: 13.5px; } .bar.page { order: 0; flex: 0 1 auto; max-width: 40%; margin: 0; }
  .stage { padding: 0 8px 8px calc(env(safe-area-inset-left) + 8px); } nav { display: none; }
  .side { display: grid; background: rgb(23 16 47 / 0.62); width: 44px; height: 44px; } .left { left: calc(env(safe-area-inset-left) + 14px); } .right { right: 14px; }
}
/* With the answer beside it. */
@media (max-height: 500px) and (min-width: 480px) {
  .viewer:not(.alone) { display: grid; grid-template-columns: minmax(0, 1fr) clamp(200px, 32vw, 376px); }
  aside { max-height: none; border-radius: 0; padding: 0 env(safe-area-inset-right) 0 0; }
}
</style>
