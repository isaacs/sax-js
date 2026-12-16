const { assert, test } = require('ubqtest')
var sax = require('../lib/sax')

var ENTITIES = {
  a0: 'A',
  a1: '&a0;&a0;&a0;&a0;&a0;&a0;&a0;&a0;&a0;&a0;',
  a2: '&a1;&a1;&a1;&a1;&a1;&a1;&a1;&a1;&a1;&a1;',
  a3: '&a2;&a2;&a2;&a2;&a2;&a2;&a2;&a2;&a2;&a2;',
}

var limits = [
  {
    opt: { maxEntityCount: 10 },
    message: /^Parsed entity count exceeds max entity count/,
  },
  {
    opt: { maxEntityDepth: 2 },
    message: /^Parsed entity depth exceeds max entity depth/,
  },
]

for (const { opt, message } of limits) {
  const name = Object.keys(opt)[0]
  for (const body of ['<r>&a3;</r>', '<r x="&a3;"/>', '<r x=b&a3; />']) {
    test(name + ' stops a stream: ' + body, () => {
      var stream = sax.createStream(false, {
        unparsedEntities: true,
        ...opt,
      })
      Object.assign(stream._parser.ENTITIES, ENTITIES)
      var errors = []
      stream.on('error', er => {
        errors.push(er.message)
      })
      assert.throws(() => stream.write(body), message)
      assert.equal(errors.length, 1)
      assert.match(errors[0], message)
      assert(stream._parser.entityCount <= 11)
      // no more data, until a call to resume()
      assert.throws(() => stream.write('x'), message)
    })
  }

  test(name + ' holds if onerror clears the error', () => {
    var parser = sax.parser(true, { unparsedEntities: true, ...opt })
    Object.assign(parser.ENTITIES, ENTITIES)
    var errors = 0
    parser.onerror = () => {
      errors++
      parser.error = null
    }
    assert.throws(() => parser.write('<r>&a3;</r>'), message)
    assert.equal(errors, 1)
  })
}

test('entities within the depth limit parse after resume()', () => {
  var parser = sax.parser(true, {
    unparsedEntities: true,
    maxEntityDepth: 2,
  })
  Object.assign(parser.ENTITIES, ENTITIES)
  var text = ''
  parser.ontext = t => {
    text += t
  }
  assert.throws(() => parser.write('<r>&a3;</r>'), limits[1].message)
  parser.resume().write('&a1;</r>').close()
  assert.equal(text, 'A'.repeat(10))
})
