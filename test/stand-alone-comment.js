import { test } from 'ubqtest'
import { test as check } from './index.js'

// https://github.com/isaacs/sax-js/issues/124
test('stand alone comment', () => {
  check({
    xml: '<!-- stand alone comment -->',
    expect: [['comment', ' stand alone comment ']],
    strict: true,
    opt: {},
  })
})
