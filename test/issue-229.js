import { test } from 'ubqtest'
import { test as check } from './index.js'

// https://github.com/isaacs/sax-js/issues/229
test('issue 229', () => {
  check({
    xml: '<script>a = "</scr" + "ipt>";</script>',
    expect: [
      ['opentagstart', { name: 'script', attributes: {} }],
      [
        'opentag',
        { name: 'script', attributes: {}, isSelfClosing: false },
      ],
      ['script', 'a = "</scr" + "ipt>";'],
      ['closetag', 'script'],
    ],
    strict: false,
    opt: { lowercasetags: true, noscript: false },
  })
})
