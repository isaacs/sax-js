import { test } from 'ubqtest'
import { test as check } from './index.js'

test('xmlns as tag name', () => {
  check({
    xml: '<xmlns/>',
    expect: [
      [
        'opentagstart',
        {
          name: 'xmlns',
          attributes: {},
          ns: {},
        },
      ],
      [
        'opentag',
        {
          name: 'xmlns',
          uri: '',
          prefix: '',
          local: 'xmlns',
          attributes: {},
          ns: {},
          isSelfClosing: true,
        },
      ],
      ['closetag', 'xmlns'],
    ],
    strict: true,
    opt: {
      xmlns: true,
    },
  })
})
