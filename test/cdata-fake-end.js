import { test } from 'ubqtest'
import { test as check } from './index.js'

test('cdata fake end, one character at a time', () => {
  var p = check({
    expect: [
      ['opentagstart', { name: 'R', attributes: {} }],
      ['opentag', { name: 'R', attributes: {}, isSelfClosing: false }],
      ['opencdata', undefined],
      ['cdata', '[[[[[[[[]]]]]]]]'],
      ['closecdata', undefined],
      ['closetag', 'R'],
    ],
  })
  var x = '<r><![CDATA[[[[[[[[[]]]]]]]]]]></r>'
  for (var i = 0; i < x.length; i++) {
    p.write(x.charAt(i))
  }
  p.close()
})

test('cdata fake end, one write', () => {
  var p2 = check({
    expect: [
      ['opentagstart', { name: 'R', attributes: {} }],
      ['opentag', { name: 'R', attributes: {}, isSelfClosing: false }],
      ['opencdata', undefined],
      ['cdata', '[[[[[[[[]]]]]]]]'],
      ['closecdata', undefined],
      ['closetag', 'R'],
    ],
  })
  var x = '<r><![CDATA[[[[[[[[[]]]]]]]]]]></r>'
  p2.write(x).close()
})
