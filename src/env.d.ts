/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The Hypersona the app talks to. Defaults to the production service. */
  readonly VITE_HYPERSONA?: string
  /**
   * A client ID other than the app's own `client.json`, such as one Hypersona hosts for a local run on
   * http://localhost:5173/. Leave it empty to use the document the app serves.
   */
  readonly VITE_CLIENT_ID?: string
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<object, object, unknown>
  export default component
}

/** The part of N3 that Recall reads metadata with. Its own types bring those of Node, which are not the browser's. */
declare module 'n3' {
  interface Term { value: string }
  export class Parser {
    constructor(options: { baseIRI: string })
    parse(text: string): { subject: Term, predicate: Term, object: Term }[]
  }
}
