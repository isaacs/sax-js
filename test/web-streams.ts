import { assert, test } from 'ubqtest'
import { events, SAXStream } from '../src/index.ts'

const xml = '<r a="1">é書<b/>x</r>'
const bytes = new TextEncoder().encode(xml)
const streamOf = <T>(chunks: Iterable<T>) =>
  new ReadableStream<T>({
    start(c) {
      for (const chunk of chunks) c.enqueue(chunk)
      c.close()
    },
  })
const eachByte = () => [...bytes].map(b => Uint8Array.of(b))

const collect = async (source: Parameters<typeof events>[0]) => {
  const all: [string, unknown][] = []
  const names = ['opentag', 'text', 'closetag'] as const
  for await (const list of events(source, {
    strict: true,
    events: names,
  })) {
    assert(list.length > 0)
    for (const { type, data } of list) all.push([type, data])
  }
  return all
}
const expect: [string, unknown][] = [
  ['opentag', { name: 'r', attributes: { a: '1' }, isSelfClosing: false }],
  ['text', 'é書'],
  ['opentag', { name: 'b', attributes: {}, isSelfClosing: true }],
  ['closetag', 'b'],
  ['text', 'x'],
  ['closetag', 'r'],
]

test('pipe bytes to a SAXStream', async () => {
  const stream = new SAXStream(true)
  const text: string[] = []
  let ended = 0
  stream.ontext = s => {
    text.push(s)
  }
  stream.onend = () => {
    ended++
  }
  await streamOf(eachByte()).pipeTo(stream)
  assert.deepEqual(text, ['é書', 'x'])
  assert.equal(ended, 1)
})

test('an error with no handler stops the pipe', async () => {
  const stream = new SAXStream(true)
  await assert.rejects(
    streamOf(['<a></b>', '</a>']).pipeTo(stream),
    /^Un(expected|matched)/,
  )
})

test('an error in the last chunk stops the pipe', async () => {
  const stream = new SAXStream(true)
  assert.equal(stream.onerror, undefined)
  await assert.rejects(
    streamOf(['<a>']).pipeTo(stream),
    /^Unclosed root tag/,
  )
})

test('an error with a handler does not stop the pipe', async () => {
  const stream = new SAXStream(true)
  const errors: string[] = []
  stream.onerror = er => {
    errors.push(er.message.split('\n')[0]!)
  }
  await streamOf(['<a></b>', '</a>']).pipeTo(stream)
  assert.deepEqual(errors, [
    'Unexpected close tag',
    'Unmatched closing tag: b',
  ])
})

test('events() reads all kinds of sources', async () => {
  assert.deepEqual(await collect(xml), expect)
  assert.deepEqual(await collect([xml]), expect)
  assert.deepEqual(await collect(eachByte()), expect)
  assert.deepEqual(await collect(streamOf(eachByte())), expect)
  const generator = async function* () {
    yield* eachByte()
  }
  assert.deepEqual(await collect(generator()), expect)
})

test('events() gives all events by default', async () => {
  const types: string[] = []
  for await (const list of events('<a b="c"><![CDATA[d]]></a>')) {
    for (const { type } of list) types.push(type)
  }
  assert.deepEqual(types, [
    'opentagstart',
    'attribute',
    'opentag',
    'opencdata',
    'cdata',
    'closecdata',
    'closetag',
  ])
})

test('events() throws after the events before the error', async () => {
  for (const [source, message] of [
    ['<a>x<b></c>y', /^Unexpected close tag/],
    ['<a>x<b>', /^Unclosed root tag/],
  ] as const) {
    const seen: string[] = []
    const read = async () => {
      const opt = { strict: true, events: ['opentag'] as const }
      for await (const list of events(source, opt)) {
        for (const { data } of list) seen.push(data.name)
      }
    }
    await assert.rejects(read(), message)
    assert.deepEqual(seen, ['a', 'b'])
  }
})

test('events() gives text that ends with the source', async () => {
  const text: unknown[] = []
  for await (const list of events('<a/>x', { events: ['text'] })) {
    for (const { data } of list) text.push(data)
  }
  assert.deepEqual(text, ['x'])
})

test('events() cancels the stream if the loop stops', async () => {
  let cancelled = false
  const source = new ReadableStream<string>({
    pull(c) {
      c.enqueue('<a>')
    },
    cancel() {
      cancelled = true
    },
  })
  for await (const list of events(source)) {
    assert(list.length > 0)
    break
  }
  assert(cancelled)
})
