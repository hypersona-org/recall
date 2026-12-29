<script setup lang="ts">
// One question an agent asks: who asks, the question as a headline with its text, its pictures, its links by name, the place to answer,
// and with `history` what was said on its task before. `second` is for a page that has a headline of its own.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, ref } from 'vue'
import AnswerBox from './AnswerBox.vue'
import Attachments from './Attachments.vue'
import Markdown from './Markdown.vue'
import Past from './Past.vue'
import type { Held } from './answering'
import { linksIn, type Named } from './markdown'
import { splitQuestion } from './questions'
import { colour, sayTime, type Ask, type Board } from './store'

const props = defineProps<{ board: Board, ask: Row<Ask>, keys?: boolean, history?: boolean, second?: boolean }>()
defineEmits<{ give: [Held], task: [string] }>()
const attachments = ref<InstanceType<typeof Attachments>>()
const picture = ref<number>()
const parts = computed(() => splitQuestion(props.ask.data.question))
/** What the agent attached, under the name the question gives the same address, and the links in the headline. */
const links = computed((): Named[] => {
  const names = new Map(linksIn(props.ask.data.question).map((l) => [l.href, l.name]))
  const all = [...(props.ask.data.attachments ?? []), ...parts.value.links.map((l) => l.href)]
  return [...new Set(all)].map((href) => ({ href, name: names.get(href) }))
})
</script>

<template>
  <article class="question">
    <p class="who"><span class="face" :style="{ background: colour(ask.data.from) }"></span><b>{{ ask.data.from }}</b><span class="small">asked {{ sayTime(ask.data.dateCreated) }}</span></p>
    <component :is="second ? 'h2' : 'h1'" class="title" tabindex="-1">{{ parts.title }}</component>
    <Markdown v-if="parts.rest" class="body" :text="parts.rest" @click="attachments?.follow($event)" />
    <Attachments ref="attachments" what="question" v-model:open="picture" class="links" :board="board" :links="links" :text="ask.data.question" :title="parts.title" :from="ask.data.from" @task="$emit('task', $event)">
      <AnswerBox class="viewer-box" :ask="ask" keys @give="$emit('give', $event)" />
    </Attachments>
    <AnswerBox v-if="picture === undefined" class="box" :ask="ask" :keys="keys" @give="$emit('give', $event)" />
    <slot></slot>
    <Past v-if="history" :board="board" :task="ask.data.task" :now="ask.key" />
  </article>
</template>

<style scoped>
.question { font-size: 15px; line-height: 24px; }
.who { display: flex; gap: 8px; align-items: center; margin: 0 0 14px; overflow-wrap: anywhere; }
.who b { min-width: 0; }
.who .small { flex: none; }
.who .face { width: 28px; height: 28px; }
b { font-weight: 600; }
.small { font-size: 13.5px; line-height: 20px; color: var(--muted); }
.title { font-size: 28px; line-height: 36px; letter-spacing: -0.022em; text-wrap: balance; overflow-wrap: anywhere; outline: 0; }
@media (max-width: 1500px) { .title { font-size: 24px; line-height: 32px; } }
.body { margin-top: 12px; max-width: 68ch; }
.links { margin-top: 22px; }
.box { margin-top: 32px; }
</style>
