// What does it cost to deliver one event? The tag and text are the same
// objects each time, so this measures only the delivery.
import { EventEmitter } from 'node:events'
import { inputs } from './inputs.ts'

const N = 1_000_000
const tag = { name: 'a', attributes: { b: 'c' }, isSelfClosing: false }
type Tag = typeof tag
let seen = 0
const use = (t: Tag) => {
  seen += t.name.length
}

const cases: Record<string, () => void | Promise<void>> = {
  'callback property (p.onopentag = fn)': () => {
    const p: { onopentag?: (t: Tag) => void } = { onopentag: use }
    for (let i = 0; i < N; i++) p.onopentag?.(tag)
  },
  'callback, 3 listeners in an array': () => {
    const list = [use, use, use]
    for (let i = 0; i < N; i++) for (const fn of list) fn(tag)
  },
  'callback with a new plain event object': () => {
    const fn = (e: { type: string; detail: Tag }) => use(e.detail)
    for (let i = 0; i < N; i++) fn({ type: 'opentag', detail: tag })
  },
  'EventEmitter.emit': () => {
    const e = new EventEmitter()
    e.on('opentag', use)
    for (let i = 0; i < N; i++) e.emit('opentag', tag)
  },
  'EventTarget, new Event subclass': () => {
    class TagEvent extends Event {
      tag: Tag
      constructor(t: Tag) {
        super('opentag')
        this.tag = t
      }
    }
    const e = new EventTarget()
    e.addEventListener('opentag', ev => use((ev as TagEvent).tag))
    for (let i = 0; i < N; i++) e.dispatchEvent(new TagEvent(tag))
  },
  'EventTarget, one Event used again': () => {
    class TagEvent extends Event {
      tag = tag
    }
    const e = new EventTarget()
    e.addEventListener('opentag', ev => use((ev as TagEvent).tag))
    const ev = new TagEvent('opentag')
    for (let i = 0; i < N; i++) e.dispatchEvent(ev)
  },
  'generator, yield each event': () => {
    const gen = function* () {
      for (let i = 0; i < N; i++) yield tag
    }
    for (const t of gen()) use(t)
  },
  'async generator, yield each event': async () => {
    const gen = async function* () {
      for (let i = 0; i < N; i++) yield tag
    }
    for await (const t of gen()) use(t)
  },
  'async generator, yield arrays of 1000': async () => {
    const gen = async function* () {
      for (let i = 0; i < N; i += 1000)
        yield new Array<Tag>(1000).fill(tag)
    }
    for await (const list of gen()) for (const t of list) use(t)
  },
  'ReadableStream, enqueue each event': async () => {
    let i = 0
    const s = new ReadableStream<Tag>({
      pull(c) {
        if (i++ < N) c.enqueue(tag)
        else c.close()
      },
    })
    for await (const t of s) use(t)
  },
  'ReadableStream, enqueue arrays of 1000': async () => {
    let i = 0
    const s = new ReadableStream<Tag[]>({
      pull(c) {
        if (i < N) c.enqueue(new Array<Tag>(1000).fill(tag))
        else c.close()
        i += 1000
      },
    })
    for await (const list of s) for (const t of list) use(t)
  },
}

console.log(`node ${process.version}\n\nns per event`)
for (const [name, run] of Object.entries(cases)) {
  const times = []
  for (let i = 0; i < 7; i++) {
    const t = performance.now()
    await run()
    times.push(performance.now() - t)
  }
  times.sort((a, b) => a - b)
  console.log(((times[3]! * 1e6) / N).toFixed(1).padStart(8), name)
}

// The cost to move bytes to the parser, with no parser.
console.log('\nMB/s to deliver 64 KB byte chunks as strings')
const doc = Buffer.from(inputs.feed!.repeat(10))
const chunks: Uint8Array[] = []
for (let i = 0; i < doc.length; i += 65536)
  chunks.push(doc.subarray(i, i + 65536))
const source = () =>
  new ReadableStream<Uint8Array>({
    start(c) {
      for (const chunk of chunks) c.enqueue(chunk)
      c.close()
    },
  })
const sink = () =>
  new WritableStream<string>({
    write(s) {
      seen += s.length
    },
  })
const moves: Record<string, () => void | Promise<void>> = {
  'TextDecoder in a loop': () => {
    const d = new TextDecoder()
    for (const c of chunks) seen += d.decode(c, { stream: true }).length
  },
  'pipeTo a WritableStream with its own TextDecoder': async () => {
    const d = new TextDecoder()
    await source().pipeTo(
      new WritableStream({
        write(c) {
          seen += d.decode(c, { stream: true }).length
        },
      }),
    )
  },
  'pipeThrough TextDecoderStream, then pipeTo': () =>
    source()
      .pipeThrough(new TextDecoderStream() as any)
      .pipeTo(sink() as any),
}
for (const [name, run] of Object.entries(moves)) {
  const times = []
  for (let i = 0; i < 15; i++) {
    const t = performance.now()
    await run()
    times.push(performance.now() - t)
  }
  times.sort((a, b) => a - b)
  const mbs = doc.length / 1e6 / (times[7]! / 1000)
  console.log(mbs.toFixed(0).padStart(8), name)
}
if (!seen) throw new Error('nothing ran')
