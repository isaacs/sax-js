import { assert, test } from 'ubqtest'
import sax from '../src/index.ts'
import type { SAXOptions } from '../src/index.ts'

const multipleDocuments = true

// The events of the parts, each with the position of its start tag.
const read = (parts: string[], strict: boolean, opt: SAXOptions = {}) => {
  const p = sax.parser(strict, opt)
  const log: string[] = []
  for (const type of sax.EVENTS) {
    if (type === 'ready' || type === 'end') continue
    Object.assign(p, {
      [`on${type}`]: (data: unknown) => {
        const value =
          data instanceof Error ? data.message.split('\n')[0] : data
        log.push(
          JSON.stringify([type, value, p.sawRoot, p.closedRoot, p.tags])
        )
        if (type === 'error') p.resume()
      },
    })
  }
  for (const part of parts) p.write(part)
  p.close()
  return log
}

const documents = [
  '<?xml version="1.0"?>\n<!DOCTYPE a [<!ENTITY x "y">]>\n<a b="c">d<e/></a>',
  '<?xml version="1.0" encoding="UTF-8"?><a/>',
  '<!DOCTYPE a><a>&amp;</a>',
  '<!DOCTYPE a><!DOCTYPE a><a/>',
  '<a xmlns:p="u"><p:b><![CDATA[c]]></p:b></a>',
  '<b><c/></b>',
  '<?xml version="1.0"?><!-- c --><?d e?><a/>',
  '<?xml version="1.0"?><?xml version="1.0"?><a/>',
]

test('the events are the same as for each document on its own', () => {
  for (const strict of [true, false]) {
    for (const opt of [{}, { xmlns: true }]) {
      for (const first of documents) {
        for (const second of documents) {
          const expected = [first, second, first].flatMap(xml =>
            read([xml], strict, opt)
          )
          const xml = first + second + first
          for (let i = 0; i <= xml.length; i++) {
            assert.deepEqual(
              read([xml.slice(0, i), xml.slice(i)], strict, {
                ...opt,
                multipleDocuments,
              }),
              expected
            )
          }
        }
      }
    }
  }
})

const errors = (xml: string, opt: SAXOptions = { multipleDocuments }) =>
  read([xml], true, opt)
    .map(e => JSON.parse(e))
    .filter(([type]) => type === 'error')
    .map(([, message]) => message)

test('white space, comments and byte order marks between documents', () => {
  const xml = '<?xml version="1.0"?><a/>'
  for (const between of [
    '\n',
    '\r\n <!-- c -->\n',
    '\ufeff',
    '\n\ufeff',
  ]) {
    assert.deepEqual(errors(`\ufeff${xml}${between}${xml}`), [])
  }
  assert.deepEqual(errors('<a/>x<b/>'), [
    'Text data outside of root node.',
  ])
  assert.deepEqual(errors('<a/>\ufeff', {}), [
    'Text data outside of root node.',
  ])
})

test('strict mode has the same rules in each document', () => {
  assert.deepEqual(errors('<a/><!DOCTYPE a><?xml version="1.0"?><a/>'), [
    'XML declaration not at the start of the document',
  ])
  assert.deepEqual(errors('<a/><a><!DOCTYPE a></a>'), [
    'Inappropriately located doctype declaration',
  ])
  assert.deepEqual(errors('<a/><a>'), ['Unclosed root tag'])
})

test('in loose mode, text between documents is text', () => {
  const p = sax.parser(false, { multipleDocuments })
  const log: string[] = []
  p.ontext = s => log.push(s)
  p.onopentag = tag => log.push(`<${tag.name}>`)
  p.write('<a/> x </c> &amp; <b/>').close()
  assert.deepEqual(log, ['<A>', ' x </c> & ', '<B>'])
})

test('positions continue, and there is one end event', () => {
  const p = sax.parser(true, { multipleDocuments })
  const starts: number[] = []
  let ends = 0
  p.onend = () => ends++
  p.onopentag = () => starts.push(p.startTagPosition)
  p.write('<a/>\n<b/>\n<c/>').close()
  assert.deepEqual(starts, [1, 6, 11])
  assert.equal(ends, 1)
})

test('maxEntityCount is for each document', () => {
  const opt = {
    multipleDocuments,
    unparsedEntities: true,
    maxEntityCount: 2,
  }
  const parse = (xml: string) => {
    const p = sax.parser(true, opt)
    p.ENTITIES.x = '<b/>'
    p.ENTITIES.next = '</a><a>&x;'
    p.write(xml).close()
  }
  parse('<a>&x;&x;</a><a>&x;&x;</a>')
  assert.throws(() => parse('<a>&x;&x;&x;</a>'), /max entity count/)
  // an entity that starts a document does not set the count back
  assert.throws(() => parse('<a>&next;&next;</a>'), /max entity count/)
})
