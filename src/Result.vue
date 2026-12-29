<script setup lang="ts">
// One result an agent made: who made it, what it did in its own words, the pictures and links to look at, the checks of the line as the
// agent reports them, and the place to approve it or send it back.
import type { Row } from '@hypersona-org/sdk/sync'
import { computed, ref } from 'vue'
import Attachments from './Attachments.vue'
import Icon from './Icon.vue'
import Markdown from './Markdown.vue'
import Past from './Past.vue'
import ReviewBox from './ReviewBox.vue'
import type { Held } from './answering'
import { checksOf, madeBy, tryInWords } from './foryou'
import { linksIn, type Named } from './markdown'
import { colour, lineOf, runsOf, sayTime, type Board, type Task } from './store'

const props = defineProps<{ board: Board, task: Row<Task>, keys?: boolean }>()
const emit = defineEmits<{ give: [Held], task: [string] }>()
const attachments = ref<InstanceType<typeof Attachments>>()
const picture = ref<number>()
const runs = computed(() => runsOf(props.board, props.task.key))
const run = computed(() => runs.value.at(-1))
const made = computed(() => madeBy(props.task, run.value))
const line = computed(() => lineOf(props.board, props.task.data.line))
const checks = computed(() => checksOf(line.value, run.value))
const unsent = computed(() => props.board.answering.unsent.value.find((one) => props.board.tasks.currentKey(one.key) === props.task.key))
const nth = computed(() => tryInWords(runs.value.length))
/** The result itself first, then the pull requests and what is attached to the task, each under the name the agent gives it. */
const links = computed((): Named[] => {
  const { data } = props.task
  const names = new Map(linksIn(run.value?.data.summary ?? '').map((l) => [l.href, l.name]))
  const all = [run.value?.data.link, data.result, ...(data.pullRequests ?? []), ...(data.attachments ?? [])].filter((href): href is string => !!href)
  return [...new Set(all)].map((href) => ({ href, name: names.get(href) }))
})
function give(review: Held) {
  if (unsent.value) props.board.answering.forget(unsent.value)
  emit('give', review)
}
</script>

<template>
  <article class="result">
    <p class="who"><span class="face" :style="{ background: colour(made.from) }"></span><b>{{ made.from }}</b><span class="small">finished {{ sayTime(made.at) }}{{ nth && ` · ${nth}` }}</span></p>
    <h1 tabindex="-1">{{ task.data.name }}</h1>
    <Markdown v-if="run?.data.summary" class="body" :text="run.data.summary" @click="attachments?.follow($event)" />
    <p v-else class="body small">{{ made.from }} left no words with it.</p>
    <Attachments ref="attachments" what="result" v-model:open="picture" class="links" :board="board" :links="links" :text="run?.data.summary ?? ''" :title="task.data.name" :from="made.from" @task="$emit('task', $event)">
      <ReviewBox class="viewer-box" :task="task.key" :name="task.data.name" :agent="made.from" :run="run?.key" :checks="checks" keys @give="give" />
    </Attachments>
    <section v-if="checks.length" class="checks">
      <h2>Checks <span class="small">as {{ made.from }} reports them</span></h2>
      <ul>
        <li v-for="c in checks" :key="c.text" :class="{ missing: !c.passed }"><span class="sign" aria-hidden="true"><Icon v-if="c.passed" name="check" :size="14" /><template v-else>?</template></span><span class="grow">{{ c.text }}</span><span v-if="!c.passed" class="small">Not done</span></li>
      </ul>
    </section>
    <ReviewBox v-if="picture === undefined" class="box" :task="task.key" :name="task.data.name" :agent="made.from" :run="run?.key" :checks="checks" :unsent="unsent" :keys="keys" @give="give" @seen="board.answering.see($event)" />
    <slot></slot>
    <Past :board="board" :task="task.key" :now="run?.key" />
  </article>
</template>

<style scoped>
.result { font-size: 15px; line-height: 24px; }
.who { display: flex; gap: 8px; align-items: center; margin: 0 0 14px; }
.who .face { width: 28px; height: 28px; }
b { font-weight: 600; }
.small { font-size: 13.5px; line-height: 20px; color: var(--muted); }
h1 { overflow-wrap: anywhere; outline: 0; }
.body { margin: 12px 0 0; max-width: 68ch; }
.links { margin-top: 22px; }
.checks { margin-top: 36px; }
h2 { margin-bottom: 14px; }
h2 .small { margin-left: 6px; font-weight: 400; letter-spacing: 0; }
ul { list-style: none; margin: 0; padding: 0; border: 1px solid var(--line); border-radius: 12px; }
li { display: flex; gap: 12px; align-items: center; min-height: 50px; padding: 10px 16px; overflow-wrap: anywhere; }
li + li { border-top: 1px solid var(--line); }
.sign { flex: none; width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; background: var(--green-soft); color: var(--green); font-size: 12px; font-weight: 600; }
.missing .sign { background: var(--amber-soft); color: var(--amber); }
.missing .small { flex: none; color: var(--amber); }
.box { margin-top: 32px; }
</style>
