<script setup lang="ts">
import { OAuthError } from '@hypersona-org/sdk'
import type { ConnectErrorDetail } from '@hypersona-org/sdk/connect'
import mark from '../mark.svg'
import shot from './foryou.webp'

// The page before Connect: what Recall is in one headline, the button, and a picture of the built app with made-up work.
const props = defineProps<{ session: unknown, note: string }>()
const emit = defineEmits<{ failed: [note: string] }>()
/** The answers that mean Hypersona does not know Recall, or not at this address. */
const REFUSED = ['invalid_client', 'unauthorized_client', 'invalid_redirect_uri', 'invalid_request']
const notConnected = (event: CustomEvent<ConnectErrorDetail>) => {
  // The button would add its own line, which is written for the maker of an app and not for the person.
  event.preventDefault()
  const { error } = event.detail
  if (!navigator.onLine) emit('failed', 'You’re offline. Connect again when you’re back online.')
  else if (error instanceof OAuthError && REFUSED.includes(error.code)) emit('failed', 'Hypersona didn’t accept Recall at this address.')
  else emit('failed', 'Recall can’t reach Hypersona right now. Try again in a moment.')
}

const SOURCE = 'https://github.com/hypersona-org/recall'
const connect = (el: unknown) => { if (el) (el as { session: unknown }).session = props.session }
const OTHERS: [string, string][] = [
  ['Folio', 'https://folio.hypersona.org/'],
  ['Chronicle', 'https://chronicle.hypersona.org/'],
  ['Pulse', 'https://pulse.hypersona.org/'],
]
</script>

<template>
  <div class="so">
    <div class="glow" aria-hidden="true"></div>
    <header>
      <span class="brand"><img :src="mark" alt="" width="32" height="32" />Recall</span>
      <a class="code" :href="SOURCE" target="_blank" rel="noopener">Code</a>
    </header>
    <main>
      <section class="hero">
        <h1>Your agents’ work, on a board you own.</h1>
        <p class="body">Give Claude, ChatGPT or Cursor a task. It works, asks when it needs you, and shows you the result. Everything stays in your own Hypersona.</p>
        <div class="so-connect">
          <p v-if="note" class="note" role="status">{{ note }}</p>
          <hypersona-connect full-width :ref="connect" @hypersona-connect-error="notConnected"></hypersona-connect>
          <p class="small">Free. Hypersona asks you first what Recall may see.</p>
        </div>
      </section>
      <div class="shot"><img :src="shot" alt="Recall with the questions agents ask: one is open, with its links and the buttons to answer it" width="2000" height="1125" /></div>
    </main>
    <footer class="small">
      <nav aria-label="Legal"><a href="legal/terms">Terms</a><a href="legal/privacy">Privacy</a><a href="https://hypersona.org/" target="_blank" rel="noopener">Hypersona</a></nav>
      <nav aria-label="More apps"><span>Also try</span><a v-for="[name, href] in OTHERS" :key="name" :href="href" target="_blank" rel="noopener">{{ name }}</a></nav>
    </footer>
  </div>
</template>

<style scoped>
.so { position: relative; display: flex; flex-direction: column; min-height: 100dvh; overflow: hidden; line-height: 24px; }
.glow { height: min(100%, 900px); }
header { position: relative; flex: none; display: flex; align-items: center; justify-content: space-between; height: 72px; padding: 0 40px; }
.brand { display: flex; align-items: center; gap: 10px; font-weight: 600; font-size: 18px; letter-spacing: -0.012em; }
.code { padding: 8px 0; color: var(--muted); font-weight: 600; text-decoration: none; }
a:hover { color: var(--fg); }

main { position: relative; flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: 64px; align-items: center; padding: 24px 0 24px max(40px, 6vw); }
h1 { max-width: 7.4em; font: 400 88px/88px var(--serif); letter-spacing: -0.02em; text-wrap: balance; }
.body { margin: 24px 0 30px; max-width: 34em; color: var(--muted); font-size: 18px; line-height: 28px; }
.small { margin: 0; color: var(--muted); font-size: 13.5px; line-height: 20px; }
.so-connect .small { margin-top: 14px; }
hypersona-connect { width: fit-content; }
.note { width: fit-content; max-width: 34em; margin: 0 0 16px; padding: 10px 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); }
/* The picture runs off the page, so what is in it stays large enough to read. */
.shot { height: min(740px, 76vh); overflow: hidden; border-radius: 18px 0 0 18px; box-shadow: 0 40px 100px -20px rgb(42 30 97 / 0.42), 0 0 0 1px rgb(42 30 97 / 0.1); }
.shot img { display: block; width: auto; max-width: none; height: 100%; }

footer { position: relative; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 32px; padding: 20px 40px 28px; }
nav { display: flex; flex-wrap: wrap; gap: 4px 20px; }
footer a { color: inherit; text-decoration: none; }

@media (max-width: 1500px) { main { gap: 40px; } h1 { font-size: 64px; line-height: 64px; } .shot { height: min(560px, 70vh); } }
@media (max-width: 1000px) {
  main { display: block; padding: 40px 40px 24px; }
  .shot { height: auto; margin-top: 48px; border-radius: 16px; }
  .shot img { width: 100%; height: auto; }
}
@media (max-width: 760px) {
  header { height: calc(env(safe-area-inset-top) + 72px); padding: env(safe-area-inset-top) 16px 0; }
  main { padding: 34px 16px 24px; }
  h1 { font-size: 52px; line-height: 52px; }
  hypersona-connect { width: auto; }
  .shot { margin-top: 36px; }
  footer { padding: 24px 16px calc(env(safe-area-inset-bottom) + 28px); }
  footer :is(a, span) { padding: 4px 0; }
}
</style>
