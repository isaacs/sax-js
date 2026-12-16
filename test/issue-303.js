const { test } = require('ubqtest')

// https://github.com/isaacs/sax-js/issues/303
test('quoted SGML declaration: double quotes', () => {
  require(__dirname).test({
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
  require(__dirname).test({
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
  require(__dirname).test({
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
  require(__dirname).test({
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
