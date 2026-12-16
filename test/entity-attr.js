import { test } from 'ubqtest'
import { test as check } from './index.js'

import * as sax from '../src/index.ts'
sax.ENTITIES.elem = '<B/>'
test('entity attr', () => {
  check({
    opt: { unparsedEntities: true },
    xml: `<A ATTR="&elem;"/>`,
    expect: [
      ['opentagstart', { name: 'A', attributes: {} }],
      ['attribute', { name: 'ATTR', value: '<B/>' }],
      [
        'opentag',
        { name: 'A', attributes: { ATTR: '<B/>' }, isSelfClosing: true },
      ],
      ['closetag', 'A'],
    ],
  })
})
