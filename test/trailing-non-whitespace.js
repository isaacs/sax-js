import { test } from 'ubqtest'
import { test as check } from './index.js'

test('trailing non whitespace', () => {
  check({
    xml: '<span>Welcome,</span> to monkey land',
    expect: [
      [
        'opentagstart',
        {
          name: 'SPAN',
          attributes: {},
        },
      ],
      [
        'opentag',
        {
          name: 'SPAN',
          attributes: {},
          isSelfClosing: false,
        },
      ],
      ['text', 'Welcome,'],
      ['closetag', 'SPAN'],
      ['text', ' to monkey land'],
      ['end'],
      ['ready'],
    ],
    strict: false,
    opt: {},
  })
})
