import { test } from 'ubqtest'
import { test as check } from './index.js'

test('unparsed entities quote in attr', () => {
  check({
    opt: { unparsedEntities: true },
    xml: '<doc a="&#34;">' + '</doc>',
    expect: [
      ['opentagstart', { name: 'DOC', attributes: {} }],
      ['attribute', { name: 'A', value: '"' }],
      [
        'opentag',
        { name: 'DOC', attributes: { A: '"' }, isSelfClosing: false },
      ],
      ['closetag', 'DOC'],
    ],
  })
})
