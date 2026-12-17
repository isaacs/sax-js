import { test } from 'ubqtest'
import { test as check } from './index.js'

// stray ending tags should just be ignored in non-strict mode.
// https://github.com/isaacs/sax-js/issues/32
test('stray ending', () => {
  check({
    xml: '<a><b></c></b></a>',
    expect: [
      [
        'opentagstart',
        {
          name: 'A',
          attributes: {},
        },
      ],
      [
        'opentag',
        {
          name: 'A',
          attributes: {},
          isSelfClosing: false,
        },
      ],
      [
        'opentagstart',
        {
          name: 'B',
          attributes: {},
        },
      ],
      [
        'opentag',
        {
          name: 'B',
          attributes: {},
          isSelfClosing: false,
        },
      ],
      ['text', '</c>'],
      ['closetag', 'B'],
      ['closetag', 'A'],
    ],
    strict: false,
    opt: {},
  })
})
