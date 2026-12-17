import { test } from 'ubqtest'
import { test as check } from './index.js'

test('opentagstart #1', () => {
  check({
    xml: "<root length='12345'></root>",
    expect: [
      [
        'opentagstart',
        {
          name: 'root',
          ns: {},
          attributes: {},
        },
      ],
      [
        'attribute',
        {
          name: 'length',
          value: '12345',
          prefix: '',
          local: 'length',
          uri: '',
        },
      ],
      [
        'opentag',
        {
          name: 'root',
          prefix: '',
          local: 'root',
          uri: '',
          attributes: {
            length: {
              name: 'length',
              value: '12345',
              prefix: '',
              local: 'length',
              uri: '',
            },
          },
          ns: {},
          isSelfClosing: false,
        },
      ],
      ['closetag', 'root'],
    ],
    strict: true,
    opt: {
      xmlns: true,
    },
  })
})

test('opentagstart #2', () => {
  check({
    xml: "<root length='12345'></root>",
    expect: [
      [
        'opentagstart',
        {
          name: 'root',
          attributes: {},
        },
      ],
      [
        'attribute',
        {
          name: 'length',
          value: '12345',
        },
      ],
      [
        'opentag',
        {
          name: 'root',
          attributes: {
            length: '12345',
          },
          isSelfClosing: false,
        },
      ],
      ['closetag', 'root'],
    ],
    strict: true,
  })
})
