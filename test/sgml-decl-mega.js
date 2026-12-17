import { assert, test } from 'ubqtest'
import * as sax from '../src/index.ts'

// Parse time must grow linearly with the length of the declaration.
// Linear parsing takes a few ms. Quadratic parsing takes many seconds.
var size = 64 * 1024
var maxMs = 1000

test('large sgml declaration parses in linear time', () => {
  var decl = 'A'.repeat(size)
  for (var strict of [true, false]) {
    var parser = sax.parser(strict)
    var found = null
    parser.onsgmldeclaration = d => {
      found = d
    }
    var start = Date.now()
    parser.write('<!' + decl + '><r/>').close()
    var ms = Date.now() - start
    assert.equal(found, decl)
    assert(ms < maxMs, 'took ' + ms + 'ms, expected < ' + maxMs + 'ms')
  }
})
