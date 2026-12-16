import { assert, test } from 'ubqtest'
import * as sax from '../src/index.ts'

// `{ __proto__: x }` sets the prototype, so compare entries instead
const parse = (strict, xmlns, xml) => {
  var parser = sax.parser(strict, { xmlns, lowercase: true })
  var events = []
  var attributes
  parser.onattribute = a => {
    events.push([a.name, a.value])
  }
  parser.onopentag = tag => {
    attributes = tag.attributes
  }
  parser.onerror = () => {
    parser.resume()
  }
  parser.write(xml).close()
  assert.equal(Object.getPrototypeOf(attributes), Object.prototype)
  var entries = Object.entries(attributes).map(([name, a]) => [
    name,
    xmlns && typeof a === 'object' ? a.value : a,
  ])
  return { events, entries }
}

for (const xmlns of [false, true]) {
  const mode = xmlns ? 'xmlns: ' : ''
  for (const strict of [true, false]) {
    const name = mode + (strict ? 'strict: ' : 'loose: ')

    test(name + '__proto__ is an own attribute', () => {
      var expect = [
        ['__proto__', 'first'],
        ['ordinary', 'second'],
      ]
      var xml = '<r __proto__="first" ordinary="second"/>'
      var { events, entries } = parse(strict, xmlns, xml)
      assert.deepEqual(events, expect)
      assert.deepEqual(entries, expect)
    })

    test(name + 'the first __proto__ attribute wins', () => {
      var expect = [['__proto__', 'first']]
      var xml = '<r __proto__="first" __proto__="second"/>'
      var { events, entries } = parse(strict, xmlns, xml)
      assert.deepEqual(events, expect)
      assert.deepEqual(entries, expect)
    })
  }

  test(mode + 'loose: __proto__ without a value', () => {
    var expect = [
      ['__proto__', ''],
      ['b', 'x'],
    ]
    var { events, entries } = parse(false, xmlns, '<r __proto__ b="x"/>')
    assert.deepEqual(events, expect)
    assert.deepEqual(entries, expect)
  })
}
