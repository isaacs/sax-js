import { test } from 'ubqtest'
import { test as check } from './index.js'

test('processing instruction that ends with ?', () => {
  check({
    xml: '<r><?Is this legal XML??><?Is this legal XML? ?></r>',
    expect: [
      ['opentagstart', { name: 'R', attributes: {} }],
      ['opentag', { name: 'R', attributes: {}, isSelfClosing: false }],
      ['processinginstruction', { name: 'Is', body: 'this legal XML?' }],
      ['processinginstruction', { name: 'Is', body: 'this legal XML? ' }],
      ['closetag', 'R'],
    ],
  })
})
