import { test } from 'ubqtest'
import { test as check } from './index.js'

// split high-order numeric attributes into surrogate pairs
test('emoji', () => {
  check({
    xml: '<a>&#x1f525;</a>',
    expect: [
      ['opentagstart', { name: 'A', attributes: {} }],
      ['opentag', { name: 'A', attributes: {}, isSelfClosing: false }],
      ['text', '\ud83d\udd25'],
      ['closetag', 'A'],
    ],
    strict: false,
    opt: {},
  })
})
