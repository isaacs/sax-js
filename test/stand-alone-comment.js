const { test } = require('ubqtest')

// https://github.com/isaacs/sax-js/issues/124
test('stand alone comment', () => {
  require(__dirname).test({
    xml: '<!-- stand alone comment -->',
    expect: [['comment', ' stand alone comment ']],
    strict: true,
    opt: {},
  })
})
