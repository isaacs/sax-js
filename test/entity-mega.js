import { test } from 'ubqtest'
import { test as check } from './index.js'

import * as sax from '../src/index.ts'
var xml = '<r>'
var text = ''
for (var i in sax.ENTITIES) {
  xml += '&' + i + ';'
  text += sax.ENTITIES[i]
}
xml += '</r>'
test('entity mega', () => {
  check({
    xml: xml,
    expect: [
      ['opentagstart', { name: 'R', attributes: {} }],
      ['opentag', { name: 'R', attributes: {}, isSelfClosing: false }],
      ['text', text],
      ['closetag', 'R'],
    ],
  })
})
