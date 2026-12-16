var t = require('tap')
var sax = require('../lib/sax')

// Parse time must grow linearly with the length of the declaration.
// Linear parsing takes a few ms. Quadratic parsing takes many seconds.
var size = 64 * 1024
var maxMs = 1000

t.test('large sgml declaration parses in linear time', t => {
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
    t.equal(found, decl)
    t.ok(ms < maxMs, 'took ' + ms + 'ms, expected < ' + maxMs + 'ms')
  }
  t.end()
})
