import { assert, test } from 'ubqtest'
import * as sax from '../src/index.ts'

// A numeric reference (like &#10;) is one character. It can not contain
// other entities, so it does not count toward the entity limits.
for (const strict of [true, false]) {
  const mode = strict ? 'strict: ' : 'loose: '
  const parse = (opt, xml) => {
    var parser = sax.parser(strict, { unparsedEntities: true, ...opt })
    parser.ENTITIES = { ...parser.ENTITIES, foo: 'bar' }
    var text = ''
    parser.ontext = t => {
      text += t
    }
    parser.write(xml)
    assert.equal(parser.entityCount, 0)
    parser.close()
    return text
  }

  test(mode + 'numeric references do not count', () => {
    var opt = { maxEntityCount: 2, maxEntityDepth: 1 }
    var xml = '<r>' + '&#10;'.repeat(10) + '</r>'
    assert.equal(parse(opt, xml), '\n'.repeat(10))
  })

  test(mode + 'hex references do not count', () => {
    var xml = '<r>&#x41;&#x42;&#x43;&#x44;&#x45;</r>'
    assert.equal(parse({ maxEntityCount: 2 }, xml), 'ABCDE')
  })

  test(mode + 'named entities count', () => {
    assert.throws(
      () => parse({ maxEntityCount: 3 }, '<r>&foo;&foo;&foo;&foo;</r>'),
      /^Parsed entity count exceeds max entity count/,
    )
  })
}
