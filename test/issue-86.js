import { test } from 'ubqtest'
import { test as check } from './index.js'

test('issue 86 #1', () => {
  check({
    xml: '<root>abc</root>de<f',
    expect: [
      [
        'opentagstart',
        {
          name: 'ROOT',
          attributes: {},
        },
      ],
      [
        'opentag',
        {
          name: 'ROOT',
          attributes: {},
          isSelfClosing: false,
        },
      ],
      ['text', 'abc'],
      ['closetag', 'ROOT'],
      ['text', 'de<f'],
    ],
    strict: false,
    opt: {},
  })
})

test('issue 86 #2', () => {
  check({
    xml: '<root>abc</root>de<f',
    expect: [
      [
        'opentagstart',
        {
          name: 'root',
          attributes: {},
        },
      ],
      [
        'opentag',
        {
          name: 'root',
          attributes: {},
          isSelfClosing: false,
        },
      ],
      ['text', 'abc'],
      ['closetag', 'root'],
      [
        'error',
        'Text data outside of root node.\nLine: 0\nColumn: 17\nChar: d',
      ],
      ['text', 'd'],
      [
        'error',
        'Text data outside of root node.\nLine: 0\nColumn: 18\nChar: e',
      ],
      ['text', 'e'],
      ['error', 'More than one root tag\nLine: 0\nColumn: 20\nChar: f'],
      ['error', 'Unexpected end\nLine: 0\nColumn: 20\nChar: '],
    ],
    strict: true,
    opt: {},
  })
})
