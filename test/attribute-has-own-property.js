import { assert, test } from 'ubqtest'
import * as sax from '../src/index.ts'

// An attribute can have the name of an Object.prototype method.
var cases = [
  [
    'loose, no value',
    false,
    '<a hasOwnProperty b="y"/>',
    ['HASOWNPROPERTY', 'B'],
  ],
  [
    'strict, with value',
    true,
    '<a hasOwnProperty="x" b="y"/>',
    ['hasOwnProperty', 'b'],
  ],
]

cases.forEach(([name, strict, xml, expect]) => {
  test('attribute named hasOwnProperty: ' + name, () => {
    var parser = sax.parser(strict)
    var names = []
    parser.onattribute = a => {
      names.push(a.name)
    }
    parser.write(xml).close()
    assert.deepEqual(names, expect)
  })
})

test('duplicate check works after an attribute named hasOwnProperty', () => {
  var parser = sax.parser(true)
  var attributes = null
  parser.onerror = er => {
    assert.match(er.message, /^Duplicate attribute: b\n/)
    parser.resume()
  }
  parser.onopentag = node => {
    attributes = node.attributes
  }
  parser.write('<a hasOwnProperty="x" b="1" b="2"/>').close()
  assert.deepEqual(attributes, { hasOwnProperty: 'x', b: '1' })
})
