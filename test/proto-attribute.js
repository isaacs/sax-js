var t = require('tap')
var sax = require('../lib/sax')

for (var xmlns of [false, true]) {
  t.test('__proto__ is an own attribute with xmlns=' + xmlns, t => {
    var parser = sax.parser(true, { xmlns: xmlns })
    var events = []
    var tag
    parser.onattribute = attribute => events.push(attribute)
    parser.onopentag = opened => {
      tag = opened
    }
    parser.write('<r __proto__="first" ordinary="second"/>').close()

    var attributes = tag.attributes
    var expected =
      xmlns ?
        {
          name: '__proto__',
          value: 'first',
          prefix: '',
          local: '__proto__',
          uri: '',
        }
      : 'first'
    t.same(Object.keys(attributes), ['__proto__', 'ordinary'])
    t.same(attributes.__proto__, expected)
    t.equal(Object.getPrototypeOf(attributes), Object.prototype)
    t.equal(
      Object.prototype.hasOwnProperty.call(attributes, '__proto__'),
      true
    )
    t.equal(attributes.value, undefined)
    t.equal('value' in attributes, false)
    var keys = []
    for (var key in attributes) keys.push(key)
    t.same(keys, ['__proto__', 'ordinary'])
    t.same(JSON.parse(JSON.stringify(attributes)).__proto__, expected)
    t.same(
      events[0],
      xmlns ? expected : { name: '__proto__', value: 'first' }
    )
    t.end()
  })
}

t.test(
  'repeated __proto__ attribute keeps the first value without namespaces',
  t => {
    var parser = sax.parser(true)
    var tag
    parser.onopentag = opened => {
      tag = opened
    }
    parser.write('<r __proto__="first" __proto__="second"/>').close()
    t.equal(tag.attributes.__proto__, 'first')
    t.same(Object.keys(tag.attributes), ['__proto__'])
    t.equal(Object.getPrototypeOf(tag.attributes), Object.prototype)
    t.end()
  }
)
