import { test } from 'ubqtest'
import { test as check } from './index.js'

// https://github.com/isaacs/sax-js/issues/303
test('quoted SGML declaration: double quotes', () => {
  check({
    xml: '<!ENTITY "x"> <a></a>',
    expect: [
      ['sgmldeclaration', 'ENTITY "x"'],
      ['text', ' '],
      ['opentagstart', { name: 'a', attributes: {} }],
      ['opentag', { name: 'a', attributes: {}, isSelfClosing: false }],
      ['closetag', 'a'],
    ],
    strict: true,
  })
})

test('quoted SGML declaration: single quotes', () => {
  check({
    xml: "<!ENTITY 'x'> <a></a>",
    expect: [
      ['sgmldeclaration', "ENTITY 'x'"],
      ['text', ' '],
      ['opentagstart', { name: 'a', attributes: {} }],
      ['opentag', { name: 'a', attributes: {}, isSelfClosing: false }],
      ['closetag', 'a'],
    ],
    strict: true,
  })
})

test('quoted SGML declaration: close bracket inside quotes', () => {
  check({
    xml: '<!ENTITY "a>b"> <a></a>',
    expect: [
      ['sgmldeclaration', 'ENTITY "a>b"'],
      ['text', ' '],
      ['opentagstart', { name: 'a', attributes: {} }],
      ['opentag', { name: 'a', attributes: {}, isSelfClosing: false }],
      ['closetag', 'a'],
    ],
    strict: true,
  })
})

test('quoted SGML declaration: loose mode', () => {
  check({
    xml: '<!ENTITY "x"> <a></a>',
    expect: [
      ['sgmldeclaration', 'ENTITY "x"'],
      ['text', ' '],
      ['opentagstart', { name: 'A', attributes: {} }],
      ['opentag', { name: 'A', attributes: {}, isSelfClosing: false }],
      ['closetag', 'A'],
    ],
    strict: false,
  })
})
