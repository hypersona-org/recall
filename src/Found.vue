<script setup lang="ts">
// Text with what the search found marked in it. The pieces are plain text, so nothing in a comment runs as HTML.
import { pieces } from './find'

defineProps<{ text: string, words: string }>()
</script>

<template><span><template v-for="(piece, i) in pieces(text, words)" :key="i"><mark v-if="i % 2">{{ piece }}</mark><template v-else>{{ piece }}</template></template></span></template>

<style scoped>
mark { background: #ffe8b8; color: inherit; border-radius: 3px; padding: 0 1px; }
</style>
