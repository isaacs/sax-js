import { test } from 'ubqtest'
import { test as check } from './index.js'

// https://github.com/isaacs/sax-js/issues/35
test('issue 35', () => {
  check({
    xml: '<xml>&#Xd;&#X0d;\n</xml>',
    expect: [
      ['opentagstart', { name: 'xml', attributes: {} }],
      ['opentag', { name: 'xml', attributes: {}, isSelfClosing: false }],
      ['text', '\r\r\n'],
      ['closetag', 'xml'],
    ],
    strict: true,
    opt: {},
  })
})
