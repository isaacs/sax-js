import { test } from 'ubqtest'
import { test as check } from './index.js'

// non-strict: no error
test('attribute no space: non-strict: no error', () => {
  check({
    xml: '<root attr1="first"attr2="second"/>',
    expect: [
      ['opentagstart', { name: 'root', attributes: {} }],
      ['attribute', { name: 'attr1', value: 'first' }],
      ['attribute', { name: 'attr2', value: 'second' }],
      [
        'opentag',
        {
          name: 'root',
          attributes: { attr1: 'first', attr2: 'second' },
          isSelfClosing: true,
        },
      ],
      ['closetag', 'root'],
    ],
    strict: false,
    opt: { lowercase: true },
  })
})

// strict: should give an error, but still parse
test('attribute no space: strict: should give an error, but still parse', () => {
  check({
    xml: '<root attr1="first"attr2="second"/>',
    expect: [
      ['opentagstart', { name: 'root', attributes: {} }],
      ['attribute', { name: 'attr1', value: 'first' }],
      [
        'error',
        'No whitespace between attributes\nLine: 0\nColumn: 20\nChar: a',
      ],
      ['attribute', { name: 'attr2', value: 'second' }],
      [
        'opentag',
        {
          name: 'root',
          attributes: { attr1: 'first', attr2: 'second' },
          isSelfClosing: true,
        },
      ],
      ['closetag', 'root'],
    ],
    strict: true,
    opt: {},
  })
})

// strict: other cases should still pass
test('attribute no space: strict: other cases should still pass #1', () => {
  check({
    xml: '<root attr1="first" attr2="second"/>',
    expect: [
      ['opentagstart', { name: 'root', attributes: {} }],
      ['attribute', { name: 'attr1', value: 'first' }],
      ['attribute', { name: 'attr2', value: 'second' }],
      [
        'opentag',
        {
          name: 'root',
          attributes: { attr1: 'first', attr2: 'second' },
          isSelfClosing: true,
        },
      ],
      ['closetag', 'root'],
    ],
    strict: true,
    opt: {},
  })
})

// strict: other cases should still pass
test('attribute no space: strict: other cases should still pass #2', () => {
  check({
    xml: '<root attr1="first"\nattr2="second"/>',
    expect: [
      ['opentagstart', { name: 'root', attributes: {} }],
      ['attribute', { name: 'attr1', value: 'first' }],
      ['attribute', { name: 'attr2', value: 'second' }],
      [
        'opentag',
        {
          name: 'root',
          attributes: { attr1: 'first', attr2: 'second' },
          isSelfClosing: true,
        },
      ],
      ['closetag', 'root'],
    ],
    strict: true,
    opt: {},
  })
})

// strict: other cases should still pass
test('attribute no space: strict: other cases should still pass #3', () => {
  check({
    xml: '<root attr1="first"  attr2="second"/>',
    expect: [
      ['opentagstart', { name: 'root', attributes: {} }],
      ['attribute', { name: 'attr1', value: 'first' }],
      ['attribute', { name: 'attr2', value: 'second' }],
      [
        'opentag',
        {
          name: 'root',
          attributes: { attr1: 'first', attr2: 'second' },
          isSelfClosing: true,
        },
      ],
      ['closetag', 'root'],
    ],
    strict: true,
    opt: {},
  })
})
