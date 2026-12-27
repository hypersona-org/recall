<script setup lang="ts">
// Draws Markdown as elements with text in them. It never sets HTML, and it loads nothing: an image becomes a link.
import { computed, h, type VNode } from 'vue'
import { markdown, type Block, type Inline } from './markdown'

const props = defineProps<{ text: string }>()
const blocks = computed(() => markdown(props.text))

function part(it: Inline): VNode | string {
  if (typeof it === 'string') return it
  if (it.is === 'a') return h('a', { href: it.href, title: it.href, target: '_blank', rel: 'noopener noreferrer' }, it.text)
  return it.is === 'at' ? h('span', { class: 'at' }, it.text) : h(it.is, it.text)
}
function block(it: Block): VNode {
  switch (it.is) {
    case 'pre': return h('pre', it.text)
    case 'quote': return h('blockquote', it.of.map(block))
    case 'ul': case 'ol': return h(it.is, { start: it.start }, it.items.map((item) => h('li', item.map(part))))
    default: return h(it.is === 'h' ? 'h4' : 'p', it.of.map(part))
  }
}
const Drawn = () => blocks.value.map(block)
</script>

<template><div class="md"><Drawn /></div></template>

<style scoped>
.md { overflow-wrap: anywhere; min-width: 0; }
.md :deep(p), .md :deep(li) { white-space: pre-line; }
.md :deep(:is(p, ul, ol, pre, blockquote, h4)) { margin: 0 0 10px; }
.md > :deep(:last-child), .md :deep(blockquote > :last-child) { margin-bottom: 0; }
.md :deep(:is(ul, ol)) { padding-left: 20px; }
.md :deep(li) { margin: 3px 0; }
.md :deep(h4) { font-size: 1.05em; font-weight: 600; }
.md :deep(b) { font-weight: 600; }
.md :deep(code) { font: 0.88em ui-monospace, monospace; background: #efecf6; border-radius: 5px; padding: 1px 5px; }
.md :deep(pre) { font: 0.88em/1.55 ui-monospace, monospace; background: #efecf6; border-radius: 10px; padding: 10px 12px; overflow-x: auto; overflow-wrap: normal; }
.md :deep(blockquote) { border-left: 3px solid var(--line); padding-left: 12px; color: var(--muted); }
.md :deep(a) { color: var(--sky); }
.md :deep(.at) { color: var(--primary); font-weight: 600; }
</style>
