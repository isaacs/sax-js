import { test } from 'ubqtest'
import { test as check } from './index.js'

import * as sax from '../src/index.ts'
sax.ENTITIES.attr = '1'
sax.ENTITIES.text = '2.&attr;'
test('entity recursive', () => {
  check({
    opt: { unparsedEntities: true },
    xml: `<A>&text;</A>`,
    expect: [
      ['opentagstart', { name: 'A', attributes: {} }],
      ['opentag', { name: 'A', attributes: {}, isSelfClosing: false }],
      ['text', '2.1'],
      ['closetag', 'A'],
    ],
  })
})
