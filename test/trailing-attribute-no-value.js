import { test } from 'ubqtest'
import { test as check } from './index.js'

test('trailing attribute no value', () => {
  check({
    xml: '<root attrib>',
    expect: [
      ['opentagstart', { name: 'ROOT', attributes: {} }],
      ['attribute', { name: 'ATTRIB', value: 'attrib' }],
      [
        'opentag',
        {
          name: 'ROOT',
          attributes: { ATTRIB: 'attrib' },
          isSelfClosing: false,
        },
      ],
    ],
    opt: { trim: true },
  })
})
