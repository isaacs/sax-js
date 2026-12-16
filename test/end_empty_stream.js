const { assert, test } = require('ubqtest')
var sax = require('../lib/sax')

test('end empty stream', () => {
  var saxStream = sax.createStream()
  var ended = false
  saxStream.on('end', function () {
    ended = true
  })
  saxStream.end()
  assert(ended)
})
