import { assert, test } from 'ubqtest'
import sax from '../src/index.ts'
import type { SAXOptions } from '../src/index.ts'

const read = (xml: string, opt: SAXOptions, strict = false) => {
  const p = sax.parser(strict, opt)
  const log: unknown[] = []
  p.onerror = er => {
    log.push(er.message.split('\n')[0])
    p.resume()
  }
  p.onopentag = t => log.push(['open', t.name, Object.keys(t.attributes)])
  p.onclosetag = name =>
    log.push(['close', name, !!p.tag!.isImplicitlyClosed])
  p.ontext = s => log.push(['text', s])
  p.write(xml).close()
  return log
}

test('keepCase keeps the names, and finds tags in any case', () => {
  const xml = '<Div Foo="1" BAR><bR/>x<B>y</DIV>'
  const expected = [
    ['open', 'Div', ['Foo', 'BAR']],
    ['open', 'bR', []],
    ['close', 'bR', false],
    ['text', 'x'],
    ['open', 'B', []],
    ['text', 'y'],
    ['close', 'B', true],
    ['close', 'Div', false],
  ]
  assert.deepEqual(read(xml, { keepCase: true }), expected)
  assert.deepEqual(
    read(xml, { keepCase: true, lowercase: true }),
    expected,
  )
})

test('keepCase does not change strict mode', () => {
  for (const keepCase of [true, false]) {
    assert.deepEqual(read('<A><a></A></a>', { keepCase }, true), [
      ['open', 'A', []],
      ['open', 'a', []],
      'Unexpected close tag',
      ['close', 'a', true],
      ['close', 'A', false],
      'Unmatched closing tag: a',
    ])
  }
})

test('a tag tells if the document has no close tag for it', () => {
  assert.deepEqual(read('<a><b><c></b><b><c></c></b></a>', {}), [
    ['open', 'A', []],
    ['open', 'B', []],
    ['open', 'C', []],
    ['close', 'C', true],
    ['close', 'B', false],
    ['open', 'B', []],
    ['open', 'C', []],
    ['close', 'C', false],
    ['close', 'B', false],
    ['close', 'A', false],
  ])
})
