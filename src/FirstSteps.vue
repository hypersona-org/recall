<script setup lang="ts">
// What Today shows on a board with nothing on it yet: three ways to start.
defineEmits<{ make: ['project' | 'memory'] }>()
</script>

<template>
  <div class="steps">
    <a class="card step" href="https://developer.hypersona.org/agents/mcp/" target="_blank" rel="noopener">
      <span class="art t-violet" aria-hidden="true">
        <span class="face" style="background: #c2410c"></span><span class="face mid" style="background: #0f9d76"></span><span class="face" style="background: #6366f1"></span>
      </span>
      <span class="name">Connect an agent</span>
      <span class="about muted">Claude, ChatGPT or Cursor can then pick up tasks and ask you things.</span>
      <span class="go">How to connect one <span aria-hidden="true">→</span></span>
    </a>
    <button class="card step" type="button" @click="$emit('make', 'project')">
      <span class="art t-rose" aria-hidden="true"><span class="page"><i class="title"></i><i></i><i class="last"></i></span><span class="page back"></span></span>
      <span class="name">Start a project</span>
      <span class="about muted">A goal with its tasks, such as a trip, a move or an app.</span>
      <span class="go">New project <span aria-hidden="true">→</span></span>
    </button>
    <button class="card step" type="button" @click="$emit('make', 'memory')">
      <span class="art t-sky" aria-hidden="true"><span class="say">Trains over planes</span></span>
      <span class="name">Add a memory</span>
      <span class="about muted">Something every agent you allow should know about you.</span>
      <span class="go">New memory <span aria-hidden="true">→</span></span>
    </button>
  </div>
</template>

<style scoped>
.steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; margin-top: 8px; }
.step { display: flex; flex-direction: column; align-items: flex-start; text-align: left; padding: 12px 12px 22px; cursor: pointer; text-decoration: none; box-shadow: 0 8px 30px rgb(23 19 41 / 0.05); transition: transform 0.15s, box-shadow 0.15s; }
.step:hover { transform: translateY(-2px); box-shadow: 0 14px 36px rgb(23 19 41 / 0.1); }
.name { font-size: 18px; line-height: 26px; font-weight: 600; letter-spacing: -0.012em; margin: 20px 12px 6px; }
.about { margin: 0 12px 18px; font-size: 15px; line-height: 1.5; }
.go { margin: auto 12px 0; font-weight: 600; font-size: 15px; color: var(--primary); }
.art { position: relative; width: 100%; height: 170px; border-radius: 14px; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.face { width: 60px; height: 60px; margin: 0 -7px; box-shadow: 0 0 0 4px var(--violet-soft); }
.face.mid { width: 78px; height: 78px; z-index: 1; }
.face::before, .face::after { width: 7px; height: 13px; border-radius: 4px; }
.page { position: absolute; width: 150px; padding: 16px; display: grid; gap: 9px; background: var(--card); border-radius: 12px; box-shadow: 0 8px 22px rgb(194 37 92 / 0.14); transform: rotate(-3deg); z-index: 1; }
.page.back { height: 92px; transform: rotate(5deg) translate(12px, 4px); opacity: 0.65; z-index: 0; }
.page i { height: 7px; border-radius: 4px; background: #f3d3df; }
.page .title { background: var(--rose); width: 60%; }
.page .last { width: 75%; }
.say { background: var(--card); color: var(--fg); font-size: 18px; line-height: 26px; font-weight: 500; padding: 16px 20px; border-radius: 18px 18px 18px 4px; box-shadow: 0 8px 22px rgb(59 91 219 / 0.16); }
@media (max-width: 900px) {
  .steps { grid-template-columns: 1fr; gap: 12px; }
  .step { display: grid; grid-template-columns: 92px 1fr; column-gap: 14px; padding: 10px; align-items: center; }
  .art { grid-row: 1 / 4; height: 100%; min-height: 118px; }
  .name { margin: 6px 0 2px; }
  .about { margin: 0 0 6px; font-size: 13.5px; }
  .go { margin: 0 0 6px; font-size: 13.5px; }
  .face { width: 26px; height: 26px; margin: 0 -4px; box-shadow: 0 0 0 2px var(--violet-soft); }
  .face.mid { width: 36px; height: 36px; }
  .face::before, .face::after { width: 3px; height: 6px; }
  .page { width: 58px; padding: 9px; gap: 5px; }
  .page i { height: 4px; }
  .page.back { height: 40px; transform: rotate(7deg) translate(6px, 2px); }
  .say { font-size: 13.5px; line-height: 1.15; padding: 9px 10px; margin: 0 10px; border-radius: 12px 12px 12px 3px; }
}
@media (prefers-reduced-motion: reduce) {
  .step { transition: none; }
  .step:hover { transform: none; }
}
</style>
