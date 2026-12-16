import { test } from 'ubqtest'
import { test as check } from './index.js'

test('entities', () => {
  check({
    xml:
      '<r>&rfloor; ' +
      '&spades; &copy; &rarr; &amp; ' +
      '&lt; < <  <   < &gt; &real; &weierp; &euro;</r>',
    expect: [
      ['opentagstart', { name: 'R', attributes: {} }],
      ['opentag', { name: 'R', attributes: {}, isSelfClosing: false }],
      ['text', '⌋ ♠ © → & < < <  <   < > ℜ ℘ €'],
      ['closetag', 'R'],
    ],
  })
})
