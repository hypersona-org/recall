<script setup lang="ts">
// One question an agent asks: who asks, the question as a headline with its text, its links by name, the place to answer,
// and with `history` what was said on its task before.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, ref } from 'vue'
import AnswerBox from './AnswerBox.vue'
import LinkRows from './LinkRows.vue'
import Markdown from './Markdown.vue'
import type { Held } from './answering'
import { linksIn, type Named } from './markdown'
import { saidBefore, splitQuestion, type Said } from './questions'
import { CLIENT_ID, colour, isToday, moment, type Ask, type Board } from './store'
import { useWritten } from './written'

const props = defineProps<{ board: Board, ask: Row<Ask>, keys?: boolean, history?: boolean }>()
defineEmits<{ give: [Held], task: [string] }>()
const parts = computed(() => splitQuestion(props.ask.data.question))
/** What the agent attached, under the name the question gives the same address, and the links in the headline. */
const links = computed((): Named[] => {
  const names = new Map(linksIn(props.ask.data.question).map((l) => [l.href, l.name]))
  const all = [...(props.ask.data.attachments ?? []), ...parts.value.links.map((l) => l.href)]
  return [...new Set(all)].map((href) => ({ href, name: names.get(href) }))
})
const FEW = 5
const every = ref(false)
const said = computed(() => (props.history ? saidBefore(props.ask, {
  updates: props.board.rows.updates.value, asks: props.board.rows.asks.value, answers: props.board.rows.answers.value, runs: props.board.rows.runs.value,
}) : []))
const shown = computed(() => (every.value ? said.value : said.value.slice(0, FEW)))
const written = useWritten(props.board.writers, CLIENT_ID, computed(() => said.value.flatMap((s) => (s.who === 'you' && s.resource ? [{ key: s.key, resource: s.resource, text: s.text }] : []))))
const writer = (s: Said) => written.value.get(s.key)?.by ?? s.who
const HOW = { said: '', asked: ' asked', answered: ' answered', finished: ' finished' }
const time = (iso: string) => (isToday(iso) ? `at ${moment(iso)}` : moment(iso))
</script>

<template>
  <article class="question">
    <p class="who"><span class="face" :style="{ background: colour(ask.data.from) }"></span><b>{{ ask.data.from }}</b><span class="small">asked {{ time(ask.data.dateCreated) }}</span></p>
    <h1 tabindex="-1">{{ parts.title }}</h1>
    <Markdown v-if="parts.rest" class="body" :text="parts.rest" />
    <LinkRows class="links" :board="board" :links="links" @task="$emit('task', $event)" />
    <AnswerBox class="box" :ask="ask" :keys="keys" @give="$emit('give', $event)" />
    <slot></slot>
    <section v-if="said.length">
      <h2>What came before</h2>
      <ol>
        <li v-for="s in shown" :key="s.key">
          <span class="face" :class="{ me: writer(s) === 'you' }" :style="writer(s) === 'you' ? {} : { background: colour(writer(s)) }">{{ writer(s) === 'you' ? board.name[0] : '' }}</span>
          <div>
            <p class="small"><b>{{ writer(s) === 'you' ? 'You' : writer(s) }}</b>{{ HOW[s.how] }} · {{ moment(s.at) }}</p>
            <p v-if="written.get(s.key)" class="odd">Signed as you, but {{ written.get(s.key)!.how }} by {{ writer(s) }}</p>
            <Markdown :text="s.text" />
          </div>
        </li>
      </ol>
      <button v-if="said.length > shown.length" class="more" type="button" @click="every = true">Show all {{ said.length }}</button>
    </section>
  </article>
</template>

<style scoped>
.question { font-size: 15px; line-height: 24px; }
.who { display: flex; gap: 8px; align-items: center; margin: 0 0 14px; overflow-wrap: anywhere; }
.who b { min-width: 0; }
.who .small { flex: none; }
.who .face, li .face { width: 28px; height: 28px; }
b { font-weight: 600; }
.small { font-size: 13.5px; line-height: 20px; color: var(--muted); }
.small b { color: var(--fg); }
h1 { font: 600 28px/36px var(--sans); letter-spacing: -0.022em; margin: 0; text-wrap: balance; overflow-wrap: anywhere; outline: 0; }
.body { margin-top: 12px; max-width: 68ch; }
.links { margin-top: 22px; }
.box { margin-top: 32px; }
section { margin-top: 36px; }
h2 { font: 600 18px/26px var(--sans); letter-spacing: -0.012em; margin: 0 0 14px; }
ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 20px; }
li { display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 0 12px; position: relative; }
li:not(:last-child)::after { content: ''; position: absolute; left: 13.5px; top: 34px; bottom: -14px; border-left: 1px solid var(--line); }
li p { margin: 0; line-height: 28px; }
li .odd { font-size: 13.5px; line-height: 20px; font-weight: 500; color: var(--amber); }
.face.me { background: #d9d3f2; color: var(--primary); font-size: 13.5px; font-weight: 600; }
.face.me::before, .face.me::after { display: none; }
.more { margin-top: 16px; border: 0; padding: 8px 0; background: none; font-weight: 600; color: var(--primary); cursor: pointer; }
@media (max-width: 1500px) { h1 { font-size: 24px; line-height: 32px; } }
</style>
