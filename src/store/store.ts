import type { Result } from '../core/types'

export type Listener<S, E> = (events: E[], state: S) => void

/** Holds one reducer-driven state and notifies listeners after every command (rejections included). */
export class Store<S, C, E> {
  private state: S
  private readonly reduce: (state: S, command: C) => Result<S, E>
  private readonly listeners = new Set<Listener<S, E>>()

  constructor(initial: S, reduce: (state: S, command: C) => Result<S, E>) {
    this.state = initial
    this.reduce = reduce
  }

  getState(): S {
    return this.state
  }

  dispatch(command: C): E[] {
    const result = this.reduce(this.state, command)
    this.state = result.state
    for (const listener of [...this.listeners]) listener(result.events, this.state)
    return result.events
  }

  /** Swaps the whole state (e.g. resetting progress) and notifies listeners with no events. */
  replace(state: S): void {
    this.state = state
    for (const listener of [...this.listeners]) listener([], this.state)
  }

  subscribe(listener: Listener<S, E>): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
}
