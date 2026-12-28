<script setup lang="ts">
import { OAuthError } from '@hypersona-org/sdk'
import type { ConnectErrorDetail } from '@hypersona-org/sdk/connect'
import { FEATURES, ROWS, SHOT, STEPS } from './content'
import hypersonaGlyph from './hypersona-glyph.svg'

// The page before Connect, built like the Folio and Chronicle pages and kept in Recall's own look: a glass top bar,
// the serif headline and a soft glow. The picture in the middle is the built app and the consent card Hypersona
// shows, drawn here and stored nowhere.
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

const ICON = `${import.meta.env.BASE_URL}icon.svg`
const SOURCE = 'https://github.com/hypersona-org/recall'
const connect = (el: unknown) => { if (el) (el as { session: unknown }).session = props.session }
const OTHERS: [string, string][] = [
  ['Folio', 'https://folio.hypersona.org/'],
  ['Chronicle', 'https://chronicle.hypersona.org/'],
  ['Pulse', 'https://pulse.hypersona.org/'],
]
</script>

<template>
  <div class="so-page"><div class="so-glow" aria-hidden="true"></div><div class="so">
    <header class="so-bar">
      <span class="brand"><img :src="ICON" alt="" />Recall</span>
      <a class="so-code" :href="SOURCE" target="_blank" rel="noopener">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.71 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.65-.89-3.65-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0Z" /></svg>
        Code
      </a>
    </header>

    <section class="so-hero">
      <span class="eyebrow"><span class="so-new">New</span>Claude, ChatGPT and Cursor on one board</span>
      <h1 class="so-title">Your agents' work, on a board <span class="so-mark">you own.</span></h1>
      <p class="so-body">
        Recall keeps your projects, tasks, the questions agents ask and what they remember in your own Hypersona
        persona. Any agent you allow picks up work and asks when it needs you. Only you answer.
      </p>
      <div class="so-connect">
        <p v-if="note" class="so-note" role="status">{{ note }}</p>
        <hypersona-connect :ref="connect" @hypersona-connect-error="notConnected"></hypersona-connect>
        <p class="so-small">Hypersona asks you first, and you can stop Recall any time.</p>
      </div>
    </section>

    <div class="so-stage" aria-hidden="true">
      <span class="so-orb one"></span>
      <span class="so-orb two"></span>
      <figure class="so-window">
        <div class="so-window-bar"><span class="so-dots"><i></i><i></i><i></i></span><span>recall.hypersona.org</span></div>
        <img :src="SHOT" alt="" width="1440" height="960" />
      </figure>
      <div class="so-consent">
        <div class="so-consent-app">
          <img :src="ICON" alt="" width="26" height="26" />
          <span class="so-consent-name">Recall</span>
          <span class="so-reviewed">Reviewed by Hypersona</span>
        </div>
        <p class="so-consent-title">Recall would like to use your Personal persona</p>
        <div v-for="row in ROWS" :key="row.kind" class="so-consent-row">
          <span>
            <span class="so-consent-kind">{{ row.kind }}<span v-if="row.sensitive" class="so-sensitive">Sensitive</span></span>
            <span class="so-consent-actions">{{ row.actions }}</span>
          </span>
          <span class="so-switch" :class="{ on: row.on }"></span>
        </div>
        <div class="so-consent-buttons"><span>Don't allow</span><span class="allow">Allow</span></div>
      </div>
      <p class="so-agent"><i></i><span class="mono">claude-code</span> delivered "Week number is wrong in late December"</p>
    </div>

    <section class="so-features" aria-label="What Recall does">
      <article v-for="f in FEATURES" :key="f.title" class="card so-feature">
        <span class="icon" :class="{ today: 't-sky', lines: 't-violet', review: 't-rose' }[f.icon]">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path v-if="f.icon === 'today'" d="M4 6h16v14H4zM4 10h16M9 3v4M15 3v4" />
            <path v-else-if="f.icon === 'lines'" d="M4 6h16M4 12h16M4 18h10" />
            <path v-else d="M5 12l4 4 10-10" />
          </svg>
        </span>
        <h2>{{ f.title }}</h2>
        <p>{{ f.text }}</p>
      </article>
    </section>

    <ol class="so-steps">
      <li v-for="([title, text], i) in STEPS" :key="title">
        <span class="so-step-number">{{ i + 1 }}</span>
        <h2>{{ title }}</h2>
        <p>{{ text }}</p>
      </li>
    </ol>

    <footer class="so-foot">
      <span class="brand small"><img :src="ICON" alt="" />Recall</span>
      <nav class="so-links" aria-label="More apps">
        <span class="muted">Also try</span>
        <a v-for="[name, href] in OTHERS" :key="name" :href="href" target="_blank" rel="noopener">{{ name }}</a>
        <a :href="SOURCE" target="_blank" rel="noopener">Source on GitHub</a>
        <a href="legal/terms">Terms</a>
        <a href="legal/privacy">Privacy</a>
      </nav>
      <p class="so-made">
        <span>Your board stays in</span>
        <span class="so-made-where"><a class="so-hypersona" href="https://hypersona.org/" target="_blank" rel="noopener"><img :src="hypersonaGlyph" alt="" width="28" height="21" />Hypersona</a><span>· hosted in the EU</span></span>
      </p>
    </footer>
  </div></div>
</template>

<style scoped>
.so-page { --bg: #f8f7fa; --fg: #171329; --muted: #6b667d; --soft: #f1eff6; --line: #e4e1ec; --glass: rgb(255 255 255 / 0.72);
  position: relative; min-height: 100dvh; background: var(--bg); color: var(--fg); font-size: 14px; line-height: 1.45; word-spacing: normal; }
.so-glow { position: absolute; inset: 60px 0 auto; height: 260px; pointer-events: none;
  background: radial-gradient(40% 70% at 12% 50%, rgb(255 143 133 / 0.35), transparent 70%),
    radial-gradient(40% 80% at 45% 40%, rgb(173 120 255 / 0.28), transparent 70%),
    radial-gradient(35% 70% at 85% 45%, rgb(102 158 255 / 0.30), transparent 70%); filter: blur(10px); }
.so { position: relative; max-width: 1400px; margin: 0 auto; padding: 20px 40px 120px; }
.so-bar { display: grid; grid-template-columns: 1fr auto; align-items: center; height: 56px; padding: 0 16px; border-radius: 20px; background: var(--glass); border: 1px solid rgb(255 255 255 / 0.9);
  backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px); box-shadow: 0 8px 30px rgb(23 19 41 / 0.06); }
.brand img { width: 30px; height: 30px; }
.card { border-radius: 20px; }
h2 { letter-spacing: 0; }
.brand { display: flex; align-items: center; gap: 10px; font-weight: 600; font-size: 16px; }
.brand.small { font-size: 15px; }
.brand.small img { width: 24px; height: 24px; }
.so-code { display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); text-decoration: none; font-weight: 500; }
.so-code:hover { border-color: #c9c3dc; }

/* Hero */
.so-hero { display: flex; flex-direction: column; align-items: center; gap: 22px; padding: 80px 24px 56px; text-align: center; }
.eyebrow { display: inline-flex; gap: 8px; align-items: center; background: var(--card); border-radius: 999px; font-size: 12.5px; padding: 4px 12px 4px 4px; box-shadow: 0 1px 3px rgb(23 19 41 / 0.06); }
.so-new { padding: 2px 8px; border-radius: 999px; background: var(--primary); color: var(--on-primary); font-size: 11.5px; font-weight: 600; }
.so-title { margin: 0; max-width: 900px; font: 400 84px/0.98 var(--serif); letter-spacing: -0.025em; text-wrap: balance; }
.so-mark { position: relative; display: inline-block; isolation: isolate; white-space: nowrap; font-style: italic; }
.so-mark::before { content: ''; position: absolute; z-index: -1; left: -8px; right: -8px; top: 0.6em; height: 0.34em; border-radius: 8px; transform: rotate(-1.2deg);
  background: linear-gradient(90deg, rgb(255 143 133 / 0.45), rgb(173 120 255 / 0.4), rgb(102 158 255 / 0.45)); }
.so-body { max-width: 640px; margin: 0; color: var(--muted); font-size: 18.5px; line-height: 1.6; }
.so-connect { display: flex; flex-direction: column; align-items: center; gap: 12px; padding-top: 6px; }
.so-small { margin: 0; color: var(--muted); font-size: 12.5px; }
.so-note { margin: 0 0 4px; padding: 10px 14px; border-radius: 12px; background: var(--card); border: 1px solid var(--line); }

/* The picture: the built app in a window, the consent card and one agent note. */
.so-stage { position: relative; overflow: hidden; height: 700px; border-radius: 32px; border: 1px solid rgb(255 255 255 / 0.9);
  background: linear-gradient(120deg, #fdeef0, #f1ebff 50%, #e9f0ff); }
.so-orb { position: absolute; z-index: 0; border-radius: 50%; filter: blur(30px); }
.so-window, .so-consent, .so-agent { z-index: 1; }
.so-orb.one { width: 420px; height: 420px; left: -80px; bottom: -160px; background: rgb(255 143 133 / 0.45); }
.so-orb.two { width: 460px; height: 460px; right: -100px; top: -160px; background: rgb(102 158 255 / 0.4); }
.so-window { position: absolute; top: 64px; left: 12.5%; width: 75%; margin: 0; overflow: hidden; border-radius: 14px 14px 0 0;
  border: 1px solid rgb(23 19 41 / 0.08); background: var(--card); box-shadow: 0 24px 60px rgb(23 19 41 / 0.14); }
.so-window-bar { position: relative; display: flex; align-items: center; justify-content: center; height: 32px; background: var(--soft); border-bottom: 1px solid var(--line); color: var(--muted); font-size: 12px; }
.so-dots { position: absolute; left: 16px; display: flex; gap: 6px; }
.so-dots i { width: 10px; height: 10px; border-radius: 50%; background: #dcd8e6; }
.so-window img { display: block; width: 100%; height: auto; }

/* The consent card, in Hypersona's own type and colours, as the person sees it on Hypersona. */
.so-consent { position: absolute; left: 40px; bottom: 40px; display: flex; flex-direction: column; gap: 14px; width: 340px; padding: 22px;
  border: 0.78px solid #e8e0f0; border-radius: 17px; background: #fff; box-shadow: 0 20px 40px rgb(23 19 41 / 0.18);
  color: #251540; font-family: 'IBM Plex Sans', var(--sans); text-align: left; }
.so-consent-app { display: flex; align-items: center; gap: 8px; }
.so-consent-name { font: 700 17px/19px 'Chivo', var(--sans); letter-spacing: -0.015em; }
.so-reviewed { padding: 3px 8px; border-radius: 77px; background: #eadff8; font-size: 9.4px; font-weight: 500; line-height: 12.5px; }
.so-consent-title { margin: 0; font: 700 17px/22px 'Chivo', var(--sans); letter-spacing: -0.015em; }
.so-consent-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 0; border-top: 0.78px solid #e8e0f0; }
.so-consent-row > span:first-child { display: flex; flex-direction: column; gap: 1.5px; }
.so-consent-kind { display: inline-flex; align-items: center; gap: 6px; font-size: 11.7px; font-weight: 600; line-height: 15.6px; }
.so-sensitive { padding: 0 6px; border-radius: 999px; background: #fff0e6; color: #b4530a; font-size: 9.4px; font-weight: 500; }
.so-consent-actions { color: #6d5a8a; font-size: 10.1px; line-height: 14px; }
.so-switch { position: relative; flex: none; width: 25px; height: 14px; border: 1px solid #e3dde9; border-radius: 7px; background: #f4f1f7; }
.so-switch::after { content: ''; position: absolute; top: 1px; left: 1px; width: 10px; height: 10px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgb(37 21 64 / 0.2); }
.so-switch.on { border-color: #0b6e99; background: #0b6e99; }
.so-switch.on::after { left: 12px; }
.so-consent-buttons { display: flex; gap: 8px; }
.so-consent-buttons span { flex: 1; padding: 9px 12px; border: 1.17px solid #e8e0f0; border-radius: 9.4px; font-size: 11.7px; font-weight: 600; line-height: 15.6px; text-align: center; }
.so-consent-buttons .allow { border-color: #7c5cbf; background: #7c5cbf; color: #fef9f6; }

.so-agent { position: absolute; top: 420px; right: 48px; display: flex; align-items: center; gap: 8px; margin: 0; padding: 10px 16px 10px 14px;
  border-radius: 999px; background: var(--primary); color: var(--on-primary); box-shadow: 0 10px 24px rgb(23 19 41 / 0.22); font-size: 13px; white-space: nowrap; }
.so-agent .mono { font-family: var(--mono); font-size: 12px; opacity: 0.85; }
.so-agent i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: #ff8f85; }

/* What it does */
.so-features { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; padding: 72px 0 0; }
.so-feature { display: flex; flex-direction: column; gap: 10px; padding: 24px; }
.so-feature h2 { font: 400 28px/1.1 var(--serif); letter-spacing: -0.01em; margin-top: 6px; }
.so-feature p { margin: 0; color: var(--muted); font-size: 15px; line-height: 1.55; }

/* How it works */
.so-steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 48px; margin: 0; padding: 72px 24px 80px; list-style: none; }
.so-steps li { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
.so-step-number { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; background: var(--card); border: 1px solid var(--line); font-weight: 600; }
.so-steps h2 { font: 400 28px/1.1 var(--serif); }
.so-steps p { margin: 0; color: var(--muted); font-size: 15px; line-height: 1.55; }

/* Footer */
.so-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px 32px; padding: 24px 28px; border-radius: 20px; background: var(--glass); border: 1px solid rgb(255 255 255 / 0.9); }
.so-links { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 20px; font-size: 14px; }
.so-links a { color: var(--muted); text-decoration: none; font-weight: 500; }
.so-links a:hover { color: var(--fg); }
.so-made { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin: 0; color: var(--muted); font-size: 14px; }
/* Kept together: on a narrow phone the line breaks before them, never before the dot. */
.so-made-where { display: inline-flex; align-items: center; gap: 10px; white-space: nowrap; }
.so-hypersona { display: inline-flex; align-items: center; gap: 8px; color: #251540; font: 700 19px/22px 'Chivo', var(--sans); letter-spacing: -0.02em; text-decoration: none; }

/* Between a tablet and a wide screen the window would be too small to read: only the card and the note stay. */
@media (max-width: 1100px) {
  .so-stage { display: flex; flex-direction: column; align-items: center; gap: 28px; height: auto; padding: 28px 24px; }
  .so-window { display: none; }
  .so-consent, .so-agent { position: relative; inset: auto; }
  .so-consent { width: min(100%, 340px); }
  .so-features { grid-template-columns: minmax(0, 1fr); max-width: 640px; margin: 0 auto; }
}

@media (max-width: 760px) {
  .so { padding: calc(env(safe-area-inset-top) + 12px) 16px 120px; }
  .so-bar { height: 52px; }
  .so-hero { gap: 18px; padding: 40px 4px 32px; }
  .eyebrow { font-size: 12px; }
  .so-title { font-size: 50px; }
  .so-body { font-size: 16.5px; }
  .so-stage { border-radius: 24px; padding: 24px 16px; }
  .so-agent { max-width: 100%; white-space: normal; }
  .so-features { padding-top: 48px; gap: 14px; }
  .so-steps { grid-template-columns: minmax(0, 1fr); gap: 28px; padding: 56px 4px 48px; }
  .so-foot { flex-direction: column; align-items: flex-start; }
}

@media (prefers-reduced-motion: no-preference) {
  .so-window, .so-consent, .so-agent { animation: so-rise 500ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
  .so-consent { animation-delay: 120ms; }
  .so-agent { animation-delay: 240ms; }
}
@keyframes so-rise { from { opacity: 0; transform: translateY(12px); } }
</style>
