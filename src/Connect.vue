<script setup lang="ts">
// How to give an agent the board: Hypersona, what teaches it how the board works, and what to say to it.
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import Waits from './Waits.vue'
import { HELPERS } from './first'

/** `words` is what to say to the agent, `waits` ends the line that says what the page waits for. */
const props = defineProps<{ to?: string, words: string, waits: string }>()
defineEmits<{ pick: [string] }>()
const helper = computed(() => HELPERS.find((one) => one.name === props.to) ?? HELPERS[0]!)
const thing = computed(() => (helper.value.name === 'Another' ? 'your agent' : helper.value.name))
/** On a phone the commands stay folded: they are for a computer. */
const wide = matchMedia('(min-width: 761px)').matches
const copied = ref('')
async function copy(text: string, what: string) {
  copied.value = await navigator.clipboard.writeText(text).then(() => what, () => 'failed')
  if (copied.value !== 'failed') setTimeout(() => { copied.value = '' }, 2500)
}
</script>

<template>
  <div class="picks" role="group" aria-label="Who should do it?"><button v-for="h in HELPERS" :key="h.name" type="button" :aria-pressed="helper.name === h.name" @click="$emit('pick', h.name)">{{ h.name }}</button></div>
  <ol class="card do">
    <li>
      <i aria-hidden="true">1</i>
      <div>
        <h2>Add Hypersona to {{ thing }}</h2>
        <p class="muted">{{ helper.how }}</p>
        <p v-if="helper.setting" class="setting"><code>{{ helper.setting }}</code></p>
        <div class="buttons">
          <a class="primary" :href="helper.href" target="_blank" rel="noopener">{{ helper.button }}<Icon name="out" :size="16" /></a>
          <button v-if="helper.setting" class="ghost" type="button" @click="copy(helper.setting, 'setting')"><Icon :name="copied === 'setting' ? 'check' : 'copy'" :size="16" />{{ copied === 'setting' ? 'Copied' : helper.name === 'Cursor' ? 'Copy the lines' : 'Copy the address' }}</button>
        </div>
      </div>
    </li>
    <li class="extra">
      <i aria-hidden="true"><Icon name="plus" :size="16" /></i>
      <details :key="helper.name" :open="wide">
        <summary><h2>{{ helper.extra.title }}</h2><span class="tag">Optional</span><Icon class="turn" name="next" :size="16" /></summary>
        <p class="muted">{{ helper.extra.about }}</p>
        <p class="line"><code>{{ helper.extra.line }}</code><button type="button" :aria-label="copied === 'line' ? 'Copied' : 'Copy the line'" @click="copy(helper.extra.line, 'line')"><Icon :name="copied === 'line' ? 'check' : 'copy'" :size="16" /></button></p>
      </details>
    </li>
    <li>
      <i aria-hidden="true">2</i>
      <div>
        <h2>Say this to {{ thing }}</h2>
        <p class="setting">{{ words }}</p>
        <div class="buttons"><button class="ghost" type="button" @click="copy(words, 'words')"><Icon :name="copied === 'words' ? 'check' : 'copy'" :size="16" />{{ copied === 'words' ? 'Copied' : 'Copy' }}</button></div>
        <p v-if="copied === 'failed'" class="muted" role="status">Your browser does not let Recall copy. Select the text instead.</p>
      </div>
    </li>
    <li class="last"><Waits :title="`Waiting for ${thing} ${waits}`" note="This page moves on by itself." /></li>
  </ol>
</template>

<style scoped>
h2 { font: 600 15px/24px var(--sans); letter-spacing: 0; overflow-wrap: anywhere; } p { margin: 0; }
.picks { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 24px 0 16px; }
.picks button { height: 56px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); font-weight: 600; cursor: pointer; }
.picks button:hover { background: var(--wash); }
.picks [aria-pressed=true] { border-color: var(--primary); box-shadow: 0 0 0 1px var(--primary); background: var(--card); }
.do { margin: 0; padding: 0; list-style: none; border-radius: 16px; }
.do > :not(.last) { display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 0 14px; padding: 20px 22px; }
.do > * + * { border-top: 1px solid var(--line); }
.do i { width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; background: var(--tint); color: var(--primary); font: 600 13.5px/1 var(--sans); }
.setting { margin-top: 12px; padding: 14px 16px; border-radius: 10px; background: var(--wash); overflow-wrap: anywhere; user-select: text; }
code { font: 13.5px/20px var(--mono); }
.buttons { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
/* A name that is too long for a small phone goes on a second line. */
.buttons > * { max-width: 100%; height: auto; min-height: 40px; padding-block: 8px; line-height: 20px; white-space: normal; }
.buttons svg { flex: none; }
.buttons + p { margin-top: 8px; }
.primary { text-decoration: none; }
.extra i { background: none; border: 1.5px dashed #c9bdf0; }
summary { display: flex; gap: 10px; align-items: center; min-height: 28px; list-style: none; cursor: pointer; } summary::-webkit-details-marker { display: none; }
summary h2 { flex: 0 1 auto; } .tag { font-size: 13.5px; line-height: 20px; color: var(--muted); } .turn { margin-left: auto; flex: none; color: var(--muted); transition: transform .15s; } details[open] .turn { transform: rotate(90deg); }
.line { display: flex; gap: 8px; align-items: center; margin-top: 12px; padding: 6px 6px 6px 16px; border-radius: 10px; background: var(--wash); } 
.line code { flex: 1; min-width: 0; overflow-wrap: anywhere; user-select: text; } .line button { flex: none; width: 36px; height: 36px; display: grid; place-items: center; border: 0; border-radius: 8px; background: none; color: var(--muted); cursor: pointer; } .line button:hover { background: var(--card); color: var(--fg); }
@media (max-width: 760px) { .picks { grid-template-columns: 1fr 1fr; } .do > :not(.last) { padding: 18px 16px; } }
@media (max-width: 360px) { .do > :not(.last) { gap: 0 10px; padding-inline: 12px; } }
</style>
