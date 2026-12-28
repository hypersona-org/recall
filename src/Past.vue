<script setup lang="ts">
// What was said on a task before, the newest first: comments, results, and questions with their answers.
import { computed, ref } from 'vue'
import Markdown from './Markdown.vue'
import { saidBefore, type Said } from './questions'
import { CLIENT_ID, colour, moment, type Board } from './store'
import { useWritten } from './written'

/** `now` is the question or the run that is open itself. */
const props = defineProps<{ board: Board, task?: string, now?: string }>()
const FEW = 5
const every = ref(false)
const said = computed(() => saidBefore(props.task, props.now, {
  updates: props.board.rows.updates.value, asks: props.board.rows.asks.value, answers: props.board.rows.answers.value, runs: props.board.rows.runs.value,
}))
const shown = computed(() => (every.value ? said.value : said.value.slice(0, FEW)))
const written = useWritten(props.board.writers, CLIENT_ID, computed(() => said.value.flatMap((s) => (s.who === 'you' && s.resource ? [{ key: s.key, resource: s.resource, text: s.text }] : []))))
const writer = (s: Said) => written.value.get(s.key)?.by ?? s.who
const HOW = { said: '', asked: ' asked', answered: ' answered', finished: ' finished' }
</script>

<template>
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
</template>

<style scoped>
section { margin-top: 36px; }
h2 { margin-bottom: 14px; }
b { font-weight: 600; }
.small { font-size: 13.5px; line-height: 20px; color: var(--muted); }
.small b { color: var(--fg); }
ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 20px; }
li { display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 0 12px; position: relative; }
li:not(:last-child)::after { content: ''; position: absolute; left: 13.5px; top: 34px; bottom: -14px; border-left: 1px solid var(--line); }
li p { margin: 0; line-height: 28px; }
li .odd { font-size: 13.5px; line-height: 20px; font-weight: 500; color: var(--amber); }
.face.me { background: #d9d3f2; color: var(--primary); font-size: 13.5px; font-weight: 600; }
.face.me::before, .face.me::after { display: none; }
.more { margin-top: 16px; border: 0; padding: 8px 0; background: none; font-weight: 600; color: var(--primary); cursor: pointer; }
li .face { width: 28px; height: 28px; }
</style>
