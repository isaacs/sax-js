import { assert, test } from 'ubqtest'
import { test as check } from './index.js'
import * as sax from '../src/index.ts'

test('duplicate attribute', () => {
  check({
    xml: '<span id="hello" id="there"></span>',
    expect: [
      [
        'opentagstart',
        {
          name: 'SPAN',
          attributes: {},
        },
      ],
      ['attribute', { name: 'ID', value: 'hello' }],
      [
        'opentag',
        {
          name: 'SPAN',
          attributes: { ID: 'hello' },
          isSelfClosing: false,
        },
      ],
      ['closetag', 'SPAN'],
    ],
    strict: false,
    opt: {},
  })
})

for (const strict of [true, false]) {
  test('duplicate attribute, xmlns, strict: ' + strict, () => {
    var parser = sax.parser(strict, { xmlns: true, lowercase: true })
    var seen = []
    var namespaces = []
    var node = null
    var errors = []
    parser.onerror = er => {
      errors.push(er.message.split('\n')[0])
      parser.resume()
    }
    parser.onattribute = a => {
      seen.push([a.name, a.value])
    }
    parser.onopennamespace = ns => {
      namespaces.push(ns)
    }
    parser.onopentag = n => {
      node = n
    }
    parser
      .write('<r xmlns:p="u1" xmlns:p="u2" p:a="1" p:a="2" b="3"/>')
      .close()

    assert.deepEqual(
      errors,
      strict
        ? ['Duplicate attribute: xmlns:p', 'Duplicate attribute: p:a']
        : [],
    )
    // the first one wins, as it does without xmlns
    assert.deepEqual(seen, [
      ['xmlns:p', 'u1'],
      ['p:a', '1'],
      ['b', '3'],
    ])
    assert.deepEqual(namespaces, [{ prefix: 'p', uri: 'u1' }])
    assert.equal(node.attributes['p:a'].value, '1')
    assert.equal(node.attributes['p:a'].uri, 'u1')
  })
}
