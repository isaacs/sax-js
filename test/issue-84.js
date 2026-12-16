const { test } = require('ubqtest')

// https://github.com/isaacs/sax-js/issues/49
test('issue 84', () => {
  require(__dirname).test({
    xml: '<?has unbalanced "quotes?><xml>body</xml>',
    expect: [
      [
        'processinginstruction',
        { name: 'has', body: 'unbalanced "quotes' },
      ],
      ['opentagstart', { name: 'xml', attributes: {} }],
      ['opentag', { name: 'xml', attributes: {}, isSelfClosing: false }],
      ['text', 'body'],
      ['closetag', 'xml'],
    ],
    strict: false,
    opt: { lowercasetags: true, noscript: true },
  })
})
