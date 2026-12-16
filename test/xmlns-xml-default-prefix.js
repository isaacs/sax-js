import { test } from 'ubqtest'
import { test as check } from './index.js'

test('xmlns xml default prefix', () => {
  check({
    xml: '<xml:root/>',
    expect: [
      [
        'opentagstart',
        {
          name: 'xml:root',
          attributes: {},
          ns: {},
        },
      ],
      [
        'opentag',
        {
          name: 'xml:root',
          uri: 'http://www.w3.org/XML/1998/namespace',
          prefix: 'xml',
          local: 'root',
          attributes: {},
          ns: {},
          isSelfClosing: true,
        },
      ],
      ['closetag', 'xml:root'],
    ],
    strict: true,
    opt: { xmlns: true },
  })
})
