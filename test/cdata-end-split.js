import { test } from 'ubqtest'
import { test as check } from './index.js'

test('cdata end split', () => {
  check({
    expect: [
      ['opentagstart', { name: 'R', attributes: {} }],
      ['opentag', { name: 'R', attributes: {}, isSelfClosing: false }],
      ['opencdata', undefined],
      ['cdata', ' this is '],
      ['closecdata', undefined],
      ['closetag', 'R'],
    ],
  })
    .write('<r><![CDATA[ this is ]')
    .write(']>')
    .write('</r>')
    .close()
})
