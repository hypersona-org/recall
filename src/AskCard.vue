<script setup lang="ts">
// A question in short, on Today, a project and the board. The whole question, with its links, opens under For you.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed } from 'vue'
import { drafts } from './drafts'
import { splitQuestion } from './questions'
import { colour, moment, safeLink, type Ask, type Board } from './store'

const props = defineProps<{ board: Board, ask: Row<Ask> }>()
const task = computed(() => props.board.rows.tasks.value.find((t) => t.key === props.ask.data.task))
const project = computed(() => props.board.rows.projects.value.find((p) => p.key === task.value?.data.project))
const question = computed(() => splitQuestion(props.ask.data.question))
const links = computed(() => new Set([...(props.ask.data.attachments ?? []), ...question.value.links.map((l) => l.href)].filter((l) => safeLink(l))).size)
const options = computed(() => (props.ask.data.options?.length ? props.ask.data.options : ['Yes', 'No']))
const open = computed(() => `#/you/${encodeURIComponent(props.ask.key)}`)
/** A note the person began on the whole question stays there for when they take the answer back. */
const give = (text: string) => props.board.answering.give({ key: props.ask.key, to: props.ask.data.from, text, typed: drafts.get(props.ask.key) ?? '' })
</script>

<template>
  <div class="ask">
    <div class="muted who">
      <span class="face" :style="{ background: colour(ask.data.from) }"></span>
      <span class="name">{{ ask.data.from }}</span>
      <span v-if="project">· {{ project.data.name }}</span>
      <span>· {{ moment(ask.data.dateCreated) }}</span>
    </div>
    <a class="title" :href="open" @click.stop>{{ question.title }}</a>
    <div class="choices">
      <button v-for="o in options" :key="o" class="ghost" type="button" @click.stop="give(o)">{{ o }}</button>
      <a class="more" :href="open" @click.stop>{{ links ? `Read more, ${links} link${links === 1 ? '' : 's'}` : question.rest ? 'Read more' : 'Write an answer' }}</a>
    </div>
  </div>
</template>

<style scoped>
.who { display: flex; flex-wrap: wrap; gap: 2px 6px; align-items: center; font-size: 13.5px; }
.name { color: var(--fg); font-weight: 500; }
.title { display: block; margin-top: 8px; font-size: 15px; line-height: 1.5; font-weight: 500; text-decoration: none; overflow-wrap: anywhere; }
.title:hover { text-decoration: underline; text-underline-offset: 3px; }
.choices { align-items: center; }
.choices .ghost { height: auto; min-height: 32px; padding: 5px 14px; border-radius: 10px; background: var(--tint); border-color: #dcd4f5; color: var(--primary); font-weight: 500; text-align: left; }
.more { padding: 5px 4px; font-size: 13.5px; color: var(--muted); }
</style>
