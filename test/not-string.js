import * as sax from '../src/index.ts'
var parser = sax.parser(true)
import { assert, test } from 'ubqtest'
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
