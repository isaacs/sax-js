var parser = require('../').parser(true)
const { assert, test } = require('ubqtest')
test('not string', () => {
  parser.onopentag = function (node) {
    assert.deepEqual(node, {
      name: 'x',
      attributes: {},
      isSelfClosing: false,
    })
  }
  var xml = Buffer.from('<x>y</x>')
  parser.write(xml).close()
})
