declare module '@pqina/flip' {
  export interface TickInstance {
    value: unknown
  }

  export interface TickOptions {
    value?: unknown
    didInit?: (tick: TickInstance) => void
  }

  export const DOM: {
    create: (element: Element, options?: TickOptions) => TickInstance | undefined
    destroy: (element: Element) => boolean
    find: (element: Element) => TickInstance | undefined
  }

  const Tick: {
    DOM: typeof DOM
  }

  export default Tick
}

declare module '@pqina/flip/dist/flip.min.css'
