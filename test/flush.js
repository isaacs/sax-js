import { test } from 'ubqtest'
import { test as check } from './index.js'

test('flush', () => {
  var parser = check({
    expect: [
      ['opentagstart', { name: 'T', attributes: {} }],
      ['opentag', { name: 'T', attributes: {}, isSelfClosing: false }],
      ['text', 'flush'],
      ['text', 'rest'],
      ['closetag', 'T'],
    ],
  })

  parser.write('<T>flush')
  parser.flush()
  parser.write('rest</T>')
  parser.close()
})
