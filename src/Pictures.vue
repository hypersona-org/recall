<script setup lang="ts">
// Attached pictures, as large as the page allows and side by side, so they can be compared. More than four show the first
// ones large and the rest small.
import { computed } from 'vue'
import Figma from './Figma.vue'
import Icon from './Icon.vue'
import { LOST, grouped, type Picture } from './pictures'

const props = defineProps<{ pictures: Picture[] }>()
defineEmits<{ open: [number], again: [] }>()
const MANY = 4
const groups = computed(() => grouped(props.pictures))
const many = computed(() => props.pictures.length > MANY && groups.value.length > 1)
const large = computed(() => (many.value ? groups.value.slice(0, 1) : groups.value).flatMap((g) => g.pictures))
const small = computed(() => (many.value ? groups.value.slice(1) : []))
/** One or two wide pictures stand under each other on a phone. Others are swiped. */
const wide = computed(() => props.pictures.length <= 2 && props.pictures.every((p) => p.ratio > 1))
/** A whole page or a banner gets a shape that fits beside the others, and shows all of itself when it is opened. */
const shape = (p: Picture) => ({ '--r': Math.min(3.2, Math.max(0.45, p.ratio)) })
</script>

<template>
  <div class="pictures" :class="{ wide, one: pictures.length === 1 }" role="group" aria-label="Pictures">
    <div class="large">
      <figure v-for="p in large" :key="p.iri" :style="shape(p)">
        <div v-if="p.lost" class="shot lost"><Icon name="picture" :size="22" /><b>{{ p.name }}</b><span v-if="p.description">{{ p.description }}</span><small>{{ LOST[p.lost] }} <button v-if="p.lost === 'later'" type="button" class="link" @click="$emit('again')">Try again</button></small></div>
        <button v-else type="button" class="shot" :aria-label="`${p.name}, open large`" :aria-busy="!p.url || undefined" @click="$emit('open', p.index)"><img v-if="p.url" :src="p.url" :alt="p.description ?? p.name" /><span class="grow-sign"><Icon name="grow" :size="16" /></span></button>
        <figcaption><span class="name">{{ p.name }}</span><a v-if="p.source" :class="{ page: !p.source.figma }" :href="p.source.href" target="_blank" rel="noopener noreferrer" :aria-label="`${p.name}, ${p.source.open}`" :title="p.source.open"><Figma v-if="p.source.figma" /><Icon v-else name="out" :size="16" /><span v-if="p.ratio > 1 || !p.source.figma" class="word"><bdi>{{ p.source.open }}</bdi></span></a></figcaption>
      </figure>
    </div>
    <div v-if="small.length" class="small-ones">
      <div v-for="g in small" :key="g.pictures[0]!.iri" class="group">
        <div class="pair"><button v-for="p in g.pictures" :key="p.iri" type="button" class="shot" :aria-label="`${p.name}, open large`" :aria-busy="(!p.url && !p.lost) || undefined" :style="shape(p)" @click="$emit('open', p.index)"><img v-if="p.url" :src="p.url" :alt="p.description ?? p.name" /><Icon v-else-if="p.lost" name="picture" :size="22" /></button></div>
        <span class="name">{{ g.name }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.large { display: flex; gap: 16px; align-items: flex-start; }
figure { margin: 0; min-width: 0; flex: var(--r) 1 0; }
.one figure { flex: 0 1 auto; width: min(100%, calc(480px * var(--r))); }
.shot { position: relative; display: block; width: 100%; aspect-ratio: var(--r); padding: 0; border: 1px solid #d8d3e4; border-radius: 12px; overflow: hidden; background: var(--wash); color: var(--muted); cursor: zoom-in; box-shadow: 0 10px 28px -18px rgb(42 30 97 / 0.35); transition: border-color .15s, box-shadow .15s; }
.shot:hover { border-color: #a99bdb; box-shadow: 0 14px 34px -16px rgb(42 30 97 / 0.45); }
.shot:focus-visible { outline: 3px solid var(--violet); outline-offset: 2px; }
img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top; }
.grow-sign { position: absolute; right: 8px; bottom: 8px; width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; background: rgb(23 16 47 / 0.78); color: #fff; opacity: 0; transition: opacity .15s; }
.shot:hover .grow-sign, .shot:focus-visible .grow-sign { opacity: 1; }
[aria-busy] .grow-sign { display: none; }
figcaption { display: flex; gap: 0 12px; justify-content: space-between; margin-top: 8px; font-size: 13.5px; line-height: 20px; }
.name { font-weight: 600; overflow-wrap: anywhere; min-width: 0; }
figcaption a { display: inline-flex; flex: none; max-width: 60%; gap: 7px; align-items: center; align-self: start; min-height: 20px; color: var(--muted); text-decoration: none; }
figcaption a :deep(svg) { flex: none; }
.word { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* Cut at its start: the end of a host says whose site it is. */
.page .word { direction: rtl; }
figcaption a:hover { color: var(--fg); text-decoration: underline; text-underline-offset: 3px; }
.lost { height: auto; min-height: 160px; aspect-ratio: auto; display: flex; flex-direction: column; gap: 4px; align-items: center; justify-content: center; text-align: center; padding: 16px; font-size: 13.5px; line-height: 20px; overflow-wrap: anywhere; cursor: default; box-shadow: none; border-style: dashed; }
.lost b { color: var(--fg); } .lost small { font-size: 13.5px; }
.lost + figcaption .name { visibility: hidden; }
.small-ones { display: flex; flex-wrap: wrap; gap: 18px 20px; margin-top: 24px; }
.group { max-width: 100%; }
.group .pair { display: flex; gap: 8px; margin-bottom: 6px; }
.group .shot { height: 112px; width: auto; border-radius: 9px; box-shadow: none; display: grid; place-items: center; }
.group .name { font-size: 13.5px; line-height: 20px; font-weight: 500; }
@media (max-width: 760px) {
  .pictures.wide .large { flex-direction: column; gap: 20px; }
  .pictures.wide figure { width: 100%; flex: none; }
  .pictures:not(.wide, .one) .large { margin: 0 -16px; padding: 0 16px 6px; overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding: 16px; scrollbar-width: none; gap: 12px; }
  .pictures:not(.wide, .one) figure { flex: none; width: min(78vw, calc(300px * var(--r))); scroll-snap-align: start; }
  .one figure { width: min(100%, calc(420px * var(--r))); }
  .grow-sign { opacity: 1; } figcaption a { padding: 0 4px; } a:not(.page) .word { display: none; }
  figcaption:has(.page) { flex-direction: column; } figcaption .page { max-width: 100%; padding: 0; min-height: 28px; }
  .small-ones { flex-wrap: nowrap; overflow-x: auto; margin: 20px -16px 0; padding: 0 16px 4px; scrollbar-width: none; }
  .group { flex: none; }
}
/* On a phone held sideways a picture leaves room for the words above it, and gets the whole height when it is opened. */
@media (max-height: 500px) and (min-width: 600px) { .pictures .large figure { max-width: calc(60dvh * var(--r)); } }
</style>
