import { test } from 'ubqtest'
import { test as check } from './index.js'

test('cdata', () => {
  check({
    xml: '<r><![CDATA[ this is character data  ]]></r>',
    expect: [
      ['opentagstart', { name: 'R', attributes: {} }],
      ['opentag', { name: 'R', attributes: {}, isSelfClosing: false }],
      ['opencdata', undefined],
      ['cdata', ' this is character data  '],
      ['closecdata', undefined],
      ['closetag', 'R'],
    ],
  })
})
