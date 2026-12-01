/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The Hypersona the app talks to. Defaults to the production service. */
  readonly VITE_HYPERSONA?: string
  /** The app's client ID: the address of its client ID document, hosted by Hypersona. */
  readonly VITE_CLIENT_ID: string
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<object, object, unknown>
  export default component
}
