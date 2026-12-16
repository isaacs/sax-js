import { test } from 'ubqtest'
import { test as check } from './index.js'

// https://github.com/isaacs/sax-js/issues/49
test('issue 49 #1', () => {
  check({
    xml: '<xml><script>hello world</script></xml>',
    expect: [
      ['opentagstart', { name: 'xml', attributes: {} }],
      ['opentag', { name: 'xml', attributes: {}, isSelfClosing: false }],
      ['opentagstart', { name: 'script', attributes: {} }],
      [
        'opentag',
        { name: 'script', attributes: {}, isSelfClosing: false },
      ],
      ['text', 'hello world'],
      ['closetag', 'script'],
      ['closetag', 'xml'],
    ],
    strict: false,
    opt: { lowercasetags: true, noscript: true },
  })
})

test('issue 49 #2', () => {
  check({
    xml: '<xml><script><![CDATA[hello world]]></script></xml>',
    expect: [
      ['opentagstart', { name: 'xml', attributes: {} }],
      ['opentag', { name: 'xml', attributes: {}, isSelfClosing: false }],
      ['opentagstart', { name: 'script', attributes: {} }],
      [
        'opentag',
        { name: 'script', attributes: {}, isSelfClosing: false },
      ],
      ['opencdata', undefined],
      ['cdata', 'hello world'],
      ['closecdata', undefined],
      ['closetag', 'script'],
      ['closetag', 'xml'],
    ],
    strict: false,
    opt: { lowercasetags: true, noscript: true },
  })
})
