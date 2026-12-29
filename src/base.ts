export const BASE: string = import.meta.env.VITE_HYPERSONA ?? 'https://app.hypersona.org'
/** Whether an address is one of a persona's things in Hypersona, which only opens with access. */
export const own = (href: string) => href.startsWith(`${BASE}/p/`)
