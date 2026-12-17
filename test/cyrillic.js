import { test } from 'ubqtest'
import { test as check } from './index.js'

test('cyrillic', () => {
  check({
    xml: '<Р>тест</Р>',
    expect: [
      ['opentagstart', { name: 'Р', attributes: {} }],
      ['opentag', { name: 'Р', attributes: {}, isSelfClosing: false }],
      ['text', 'тест'],
      ['closetag', 'Р'],
    ],
  })
})
