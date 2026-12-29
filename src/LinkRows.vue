<script setup lang="ts">
// Links as rows with a name: Figma, Linear, GitHub, a conversation or a page elsewhere, a task or a memory, and things
// kept in the person's own Hypersona, which open in the app that reads them or are saved.
import { computed, shallowRef, watchEffect } from 'vue'
import Icon from './Icon.vue'
import { askAgain } from './again'
import { own } from './base'
import { taskNumber } from './find'
import { shownLink, type LinkKind } from './links'
import type { Named } from './markdown'
import { memoryText, openWith, type Attachment, type Board } from './store'

const props = defineProps<{ board: Board, links: Named[] }>()
defineEmits<{ task: [string] }>()
type Shown = { key: string, name: string, where: string, kind: LinkKind | 'task' | 'memory' | 'save', href?: string, attachment?: Attachment, gone?: true }

const described = shallowRef(new Map<string, Attachment>())
const round = shallowRef(0)
const retry = askAgain(() => { round.value++ })
watchEffect(async () => {
  void round.value
  const found = await Promise.all(props.links.filter((l) => own(l.href) && !props.board.rows.memories.value.some((m) => m.key === l.href)).map((l) => props.board.describe(l.href)))
  described.value = new Map(found.map((a) => [a.iri, a]))
  if (found.some((a) => a.later)) retry.later()
})
const rows = computed(() => props.links.flatMap(({ href, name }): Shown[] => {
  const task = props.board.rows.tasks.value.find((t) => t.key === href)
  if (task) return [{ key: href, name: name ?? task.data.name, where: taskNumber(task.data.number, props.board.prefix.value) || 'Task', kind: 'task' }]
  const memory = props.board.rows.memories.value.find((m) => m.key === href)
  if (memory) return [{ key: href, name: name ?? memoryText(memory.data.body).title, where: 'Memory', kind: 'memory', href: `#/memory/${encodeURIComponent(href)}` }]
  if (own(href)) {
    const attachment = described.value.get(href)
    if (attachment?.gone) return [{ key: href, name: name ?? attachment.title, where: '', kind: 'page', gone: true }]
    const app = attachment && openWith(attachment)[0]
    if (attachment?.later) return [{ key: href, name: name ?? 'Something attached', where: 'Can’t be loaded right now', kind: 'page', gone: true }]
    if (!attachment) return [{ key: href, name: name ?? '…', where: 'Hypersona', kind: 'page' }]
    return [{ key: href, name: name ?? attachment.title, where: app?.name ?? 'Save a copy', kind: app ? 'page' : 'save', href: app?.href, attachment }]
  }
  const shown = shownLink(href, name)
  return shown ? [{ key: href, ...shown }] : []
}))
const away = (row: Shown) => !!row.href && row.kind !== 'memory'
const save = (a: Attachment) => props.board.download(a).catch(() => undefined)
</script>

<template>
  <div v-if="rows.length || $slots.default" class="link-rows">
    <slot />
    <component :is="row.href ? 'a' : row.gone ? 'div' : 'button'" v-for="row in rows" :key="row.key" :type="row.href || row.gone ? undefined : 'button'" :href="row.href" :target="away(row) ? '_blank' : undefined"
      :rel="away(row) ? 'noopener noreferrer' : undefined" :title="away(row) ? row.href : undefined" @click="row.kind === 'task' ? $emit('task', row.key) : row.kind === 'save' && row.attachment ? save(row.attachment) : undefined">
      <span class="kind" :class="row.kind">
        <svg v-if="row.kind === 'figma'" width="15" height="21" viewBox="0 0 16 24" aria-hidden="true"><path fill="#f24e1e" d="M4 0h4v8H4a4 4 0 010-8z" /><path fill="#ff7262" d="M8 0h4a4 4 0 010 8H8z" /><path fill="#a259ff" d="M4 8h4v8H4a4 4 0 010-8z" /><circle cx="12" cy="12" r="4" fill="#1abcfe" /><path fill="#0acf83" d="M4 16h4v4a4 4 0 11-4-4z" /></svg>
        <svg v-else-if="row.kind === 'linear'" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#5e6ad2" /><path d="M2.5 9.5l8 8M3.5 6L14 16.5M6 3.5L16.5 14" stroke="#fff" stroke-width="1.5" /></svg>
        <svg v-else-if="row.kind === 'github'" width="20" height="20" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 014 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z" /></svg>
        <Icon v-else :name="row.kind" :size="20" />
      </span>
      <span class="name">{{ row.name }}</span><span class="where" :class="{ host: row.kind === 'page' }"><bdi>{{ row.where }}</bdi></span>
      <Icon v-if="!row.gone" class="go" :name="away(row) ? 'out' : row.kind === 'save' ? 'save' : 'next'" :size="16" />
    </component>
  </div>
</template>

<style scoped>
.link-rows { border: 1px solid var(--line); border-radius: 12px; background: var(--card); overflow: hidden; }
.link-rows > * { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 8px 16px; border: 0; background: none; color: inherit; font: inherit; text-align: left; text-decoration: none; cursor: pointer; }
.link-rows > * + * { border-top: 1px solid var(--line); }
.link-rows > :is(a, button):hover { background: var(--tint); }
.kind { width: 20px; display: grid; place-items: center; flex: none; color: var(--violet); }
.kind.chat { color: #c2562e; } .kind.github { color: #1f1b2e; } .kind.task, .kind.save { color: var(--muted); }
.link-rows > div { cursor: default; color: var(--muted); }
.link-rows > div .name { white-space: normal; }
.name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.where { flex: none; max-width: 45%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font-size: 13.5px; }
/* Cut at its start: the end of a host says whose site it is. */
.where.host { direction: rtl; }
.go { color: #8d88a0; flex: none; }
</style>
