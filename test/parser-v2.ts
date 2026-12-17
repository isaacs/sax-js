import { assert, test } from 'ubqtest'
import { parser as create } from '../src/index.ts'
import type { QualifiedAttribute, SAXParser } from '../src/index.ts'

const errorsOf = (parser: SAXParser<boolean>) => {
  const errors: string[] = []
  parser.onerror = er => {
    errors.push(er.message.split('\n')[0]!)
    parser.resume()
  }
  return errors
}

test('a doctype does not turn off the buffer limit', () => {
  const parser = create(true, { maxBufferLength: 10 })
  const errors = errorsOf(parser)
  parser.write('<!DOCTYPE a><a>')
  parser.write('<!-- 12345678901234567890')
  assert.deepEqual(errors, ['Max buffer length exceeded: comment'])
})

test('long CDATA and scripts are emitted in parts', () => {
  const parser = create(false, { maxBufferLength: 10 })
  const parts: string[] = []
  parser.oncdata = parser.onscript = s => {
    parts.push(s)
  }
  parser.write('<a><![CDATA[').write('12345678901').write('2]]>')
  parser.write('<script>').write('abcdefghijk').write('l</script>')
  assert.deepEqual(parts, ['12345678901', '2', 'abcdefghijk', 'l'])
})

test('flush() emits a part of CDATA and of a script', () => {
  const parser = create(false)
  const parts: string[] = []
  parser.oncdata = parser.onscript = s => {
    parts.push(s)
  }
  parser.write('<a><![CDATA[x').flush()
  parser.write('y]]><script>z').flush()
  assert.deepEqual(parts, ['x', 'y', 'z'])
})

test('with xmlns, an attribute with no value has all fields', () => {
  const parser = create(false, { xmlns: true, lowercase: true })
  const seen: QualifiedAttribute[] = []
  parser.onattribute = a => {
    seen.push(a)
  }
  parser.onopentag = tag => {
    assert.deepEqual(Object.values(tag.attributes), seen)
  }
  parser.write('<r xmlns:x="urn:x" x:a b="1" b />').close()
  assert.deepEqual(seen.slice(1), [
    { name: 'x:a', value: '', prefix: 'x', local: 'a', uri: 'urn:x' },
    { name: 'b', value: '1', prefix: '', local: 'b', uri: '' },
  ])
})

test('inherited names are not namespace prefixes', () => {
  for (const prefix of ['constructor', '__proto__', 'toString']) {
    const parser = create(true, { xmlns: true })
    const errors = errorsOf(parser)
    parser.write(`<${prefix}:r ${prefix}:a="v"/>`).close()
    assert.equal(errors.length, 2)
    assert.match(errors[0]!, /^Unbound namespace prefix/)
  }
})

test('__proto__ can be a namespace prefix', () => {
  const parser = create(true, { xmlns: true })
  const errors = errorsOf(parser)
  const uris: string[] = []
  parser.onopentag = tag => {
    uris.push(tag.uri)
  }
  parser.write('<__proto__:r xmlns:__proto__="urn:p"><__proto__:b/>')
  parser.write('</__proto__:r>').close()
  assert.deepEqual(errors, [])
  assert.deepEqual(uris, ['urn:p', 'urn:p'])
})

test('position: false gives no place', () => {
  const parser = create(true, { position: false })
  let message = ''
  parser.onerror = er => {
    message = er.message
  }
  parser.write('<a>\n</b>')
  assert.equal(message, 'Unmatched closing tag: b')
  assert.deepEqual(
    [parser.position, parser.line, parser.column],
    [0, 0, 0],
  )
})

test('bytes that are too few to show the encoding', () => {
  const parser = create(false)
  const text: string[] = []
  parser.ontext = s => {
    text.push(s)
  }
  parser.write(new Uint8Array([0x78])).close()
  assert.deepEqual(text, ['x'])
})

test('UTF-16 with and without a byte order mark', () => {
  const xml = '<?xml version="1.0" encoding="utf-16"?><r>é書</r>'
  for (const bom of ['', '\ufeff']) {
    for (const littleEndian of [true, false]) {
      const s = bom + xml
      const view = new DataView(new ArrayBuffer(s.length * 2))
      for (let i = 0; i < s.length; i++) {
        view.setUint16(i * 2, s.charCodeAt(i), littleEndian)
      }
      const parser = create(true)
      const text: string[] = []
      parser.ontext = t => {
        text.push(t)
      }
      for (const byte of new Uint8Array(view.buffer)) {
        parser.write(Uint8Array.of(byte))
      }
      assert.equal(parser.encoding, littleEndian ? 'utf-16le' : 'utf-16be')
      parser.close()
      assert.deepEqual(text, ['é書'])
    }
  }
})

test('write() takes other objects, and end() is close()', () => {
  const parser = create(true)
  let ended = 0
  parser.onend = () => {
    ended++
  }
  parser.write({ toString: () => '<a/>' }).end()
  assert.equal(ended, 1)
})

test('the xml and xmlns prefixes can not change', () => {
  const parser = create(true, { xmlns: true })
  const errors = errorsOf(parser)
  parser.write('<a xmlns:xml="x" xmlns:xmlns="y"/>').close()
  assert.deepEqual(errors, [
    'xml: prefix must be bound to http://www.w3.org/XML/1998/namespace',
    'xmlns: prefix must be bound to http://www.w3.org/2000/xmlns/',
  ])
})

test('write() in the end event is an error', () => {
  const parser = create(true)
  const errors = errorsOf(parser)
  parser.onend = () => {
    parser.write('<b/>')
  }
  parser.write('<a/>').close()
  assert.deepEqual(errors, [
    'Cannot write after close. Assign an onready handler.',
  ])
  assert.equal(parser.closed, false)
})

test('a handler can write() in the place that was read', () => {
  const parser = create(true)
  const log: unknown[] = []
  parser.onopentag = tag => {
    log.push([tag.name, parser.position, parser.line])
  }
  parser.onprocessinginstruction = () => {
    parser.write('<b>\n</b>')
  }
  parser.write('<a><?x?><c/></a>').close()
  assert.deepEqual(log, [
    ['a', 3, 0],
    ['b', 11, 0],
    ['c', 20, 1],
  ])
})

test(
  'time is linear for many entities or deep tags',
  { timeout: 60_000 },
  () => {
    const start = Date.now()
    const n = 100_000
    for (const xml of [
      `<a b="${'&amp;'.repeat(n)}">${'&lt;'.repeat(n)}</a>`,
      '<a>'.repeat(n) + '</a>'.repeat(n),
    ]) {
      create(true).write(xml).close()
    }
    const loose = create(false)
    loose.write('<a></b>'.repeat(n))
    loose.write('x'.repeat(50_000).split('').join('&'))
    const ms = Date.now() - start
    // about 100 ms, or many minutes if it is not linear
    assert(ms < 20_000, `took ${ms} ms`)
  },
)

test('a handler can close the parser', () => {
  for (const event of ['onopentag', 'onclosetag'] as const) {
    for (const xml of ['<a/>', '<a></a>', '<a><b/></a>']) {
      const parser = create(false)
      let calls = 0
      parser[event] = () => {
        if (calls++ === 0) parser.close()
      }
      parser.onerror = () => {
        parser.resume()
      }
      parser.write(xml)
      parser.resume().close()
      assert(calls > 0)
    }
  }
})

test('close() throws if the document is not complete', () => {
  const strict = create(true)
  for (const [xml, message] of [
    ['<a>', /^Unclosed root tag/],
    ['<a><!-- ', /^Unclosed root tag/],
    ['<a/><!-- ', /^Unexpected end/],
  ] as const) {
    strict.write(xml)
    assert.throws(() => strict.close(), message)
    // it is ready for a new document
    assert.equal(strict.error, null)
    strict.write('<a/>').close()
  }

  // not in loose mode, or if there is a handler
  create(false).write('<a><!-- ').close()
  const errors = errorsOf(strict)
  strict.write('<a>').close()
  assert.deepEqual(errors, ['Unclosed root tag'])
})
