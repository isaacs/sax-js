import { test } from 'ubqtest'
import { test as check } from './index.js'

test('cdata chunked', () => {
  check({
    expect: [
      ['opentagstart', { name: 'R', attributes: {} }],
      ['opentag', { name: 'R', attributes: {}, isSelfClosing: false }],
      ['opencdata', undefined],
      ['cdata', ' this is character data  '],
      ['closecdata', undefined],
      ['closetag', 'R'],
    ],
  })
    .write('<r><![CDATA[ this is ')
    .write('character data  ')
    .write(']]></r>')
    .close()
})
