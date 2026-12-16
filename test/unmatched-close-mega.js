var t = require('tap')
var sax = require('../lib/sax')

// Parse time must grow linearly with the number of unmatched close tags.
// Linear parsing takes a few ms. Quadratic parsing takes many seconds.
var maxMs = 1000

t.test('many unmatched close tags parse in linear time', t => {
  for (var strict of [true, false]) {
    var count = strict ? 2000 : 40000
    var parser = sax.parser(strict)
    var errors = 0
    parser.onerror = () => {
      errors++
    }
    var start = Date.now()
    parser.write('<a>'.repeat(count) + '</b>'.repeat(count))
    var ms = Date.now() - start
    // one for the unexpected tag, one because nothing matches it
    t.equal(errors, strict ? count * 2 : 0)
    t.ok(ms < maxMs, 'took ' + ms + 'ms, expected < ' + maxMs + 'ms')
  }
  t.end()
})
