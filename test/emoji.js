const { test } = require('ubqtest')

// split high-order numeric attributes into surrogate pairs
test('emoji', () => {
  require(__dirname).test({
    xml: '<a>&#x1f525;</a>',
    expect: [
      ['opentagstart', { name: 'A', attributes: {} }],
      ['opentag', { name: 'A', attributes: {}, isSelfClosing: false }],
      ['text', '\ud83d\udd25'],
      ['closetag', 'A'],
    ],
    strict: false,
    opt: {},
  })
})
