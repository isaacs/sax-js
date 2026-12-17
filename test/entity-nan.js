import { test } from 'ubqtest'
import { test as check } from './index.js'

test('entity nan', () => {
  check({
    xml: '<r>&#NaN;</r>',
    expect: [
      ['opentagstart', { name: 'R', attributes: {} }],
      ['opentag', { name: 'R', attributes: {}, isSelfClosing: false }],
      ['text', '&#NaN;'],
      ['closetag', 'R'],
    ],
  })
})
