import { EVENTS } from './event-names.ts'
import { SAXParser } from './parser.ts'
import type {
  SAXEventName,
  SAXEvents,
  SAXOptions,
  XmlnsOf,
} from './types.ts'

export type Chunk = string | Uint8Array

/** The events that `events()` can give. It throws an error instead. */
export type IterableEventName = Exclude<
  SAXEventName,
  'error' | 'end' | 'ready'
>

/** An event of `events()`. The `type` tells which `data` it has. */
export type SAXEvent<
  X extends boolean = false,
  E extends IterableEventName = IterableEventName,
> = { [K in E]: { type: K; data: SAXEvents<X>[K] } }[E]

export type EventsOptions<
  E extends IterableEventName = IterableEventName,
> = SAXOptions & {
  /** True to throw on each problem in the document. */
  strict?: boolean
  /** The events to give. The default is all. Fewer is faster. */
  events?: readonly E[]
}

// Not all browsers can iterate a ReadableStream.
async function* chunksOf(
  source: ReadableStream<Chunk> | AsyncIterable<Chunk> | Iterable<Chunk>,
): AsyncGenerator<Chunk> {
  if (typeof source === 'string') {
    yield source
  } else if ('getReader' in source) {
    const reader = source.getReader()
    let done = false
    try {
      while (true) {
        const result = await reader.read()
        done = result.done
        if (result.done) return
        yield result.value
      }
    } finally {
      if (!done) await reader.cancel()
      reader.releaseLock()
    }
  } else {
    yield* source
  }
}

/**
 * Parse a stream, and iterate over arrays of events. There is one array for
 * each chunk that has events.
 *
 * It throws the first error, after it gives the events before the error.
 */
export async function* events<
  const O extends SAXOptions,
  E extends IterableEventName = IterableEventName,
>(
  source:
    | string
    | ReadableStream<Chunk>
    | AsyncIterable<Chunk>
    | Iterable<Chunk>,
  options?: O & EventsOptions<E>,
): AsyncGenerator<SAXEvent<XmlnsOf<O>, E>[], void, undefined> {
  type Event = SAXEvent<XmlnsOf<O>, E>
  const { strict, events: names, ...opt } = options ?? {}
  const parser = new SAXParser(strict, opt)
  let list: Event[] = []
  let error: Error | undefined
  parser.onerror = er => {
    error ??= er
  }
  for (const type of names ?? EVENTS) {
    if (type === 'error' || type === 'end' || type === 'ready') continue
    const handler = (data: unknown) => {
      if (!error) list.push({ type, data } as Event)
    }
    Object.assign(parser, { [`on${type}`]: handler })
  }
  const take = () => {
    const events = list
    list = []
    return events
  }
  for await (const chunk of chunksOf(source)) {
    parser.write(chunk)
    if (list.length) yield take()
    if (error) throw error
  }
  parser.close()
  if (list.length) yield take()
  if (error) throw error
}
