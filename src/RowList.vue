<script setup lang="ts">
// A box of rows that each open something: a task over the page, or another page.
import Icon, { type IconName } from './Icon.vue'
import Priority from './Priority.vue'
import type { TaskPriority } from './kinds/task'

export interface Item { key: string, name: string, side?: string, number?: string, icon?: IconName, href?: string, task?: { priority?: TaskPriority } }
defineProps<{ items: Item[] }>()
defineEmits<{ open: [string] }>()
</script>

<template>
  <ul class="line-rows">
    <li v-for="i in items" :key="i.key">
      <component :is="i.href ? 'a' : 'button'" class="line-row" :type="i.href ? undefined : 'button'" :href="i.href" @click="i.href || $emit('open', i.key)">
        <Priority v-if="i.task" :priority="i.task.priority" /><Icon v-else-if="i.icon" :name="i.icon" :size="20" class="sign" />
        <span v-if="i.number" class="aside">{{ i.number }}</span><span class="name cut">{{ i.name }}</span><span v-if="i.side" class="aside">{{ i.side }}</span>
        <Icon v-if="i.href && !i.side" name="next" :size="16" />
      </component>
    </li>
  </ul>
</template>

<style scoped>
.aside { flex: none; font-size: 13.5px; line-height: 20px; color: var(--muted); }
.sign { color: var(--violet); }
</style>
