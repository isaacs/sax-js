import { assert, test } from 'ubqtest'
import * as sax from '../src/index.ts'

test('loose: an unknown entity is text with unparsedEntities', () => {
  for (const entity of ['&nope;', '&#0;']) {
    var parser = sax.parser(false, { unparsedEntities: true })
    var text = ''
    var attr
    parser.ontext = t => {
      text += t
    }
    parser.onattribute = a => {
      attr = a.value
    }
    parser.write('<r x="a' + entity + 'b">a' + entity + 'b</r>')
    assert.equal(parser.entityCount, 0)
    parser.close()
    assert.equal(text, 'a' + entity + 'b')
    assert.equal(attr, 'a' + entity + 'b')
  }
})

test('strict: an unknown entity is one error with unparsedEntities', () => {
  var parser = sax.parser(true, { unparsedEntities: true })
  var text = ''
  var errors = []
  parser.ontext = t => {
    text += t
  }
  parser.onerror = er => {
    errors.push(er.message)
    parser.resume()
  }
  parser.write('<r>a&nope;b</r>').close()
  assert.equal(text, 'a&nope;b')
  assert.equal(errors.length, 1)
  assert.match(errors[0], /^Invalid character entity/)
})
