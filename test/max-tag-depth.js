import { assert, test } from 'ubqtest'
import * as sax from '../src/index.ts'

var message = /^Max tag depth exceeded/

for (const strict of [true, false]) {
  const mode = strict ? 'strict: ' : 'loose: '

  test(mode + 'tags up to the limit are ok', () => {
    var parser = sax.parser(strict, { maxTagDepth: 2, lowercase: true })
    var closed = []
    parser.onclosetag = name => {
      closed.push(name)
    }
    // the limit is on depth, not on the count of tags
    parser.write('<a><b/><c></c><d>x</d></a>').close()
    assert.deepEqual(closed, ['b', 'c', 'd', 'a'])
  })

  test(mode + 'a tag past the limit stops the parser', () => {
    for (const tag of ['<c>', '<c/>']) {
      var parser = sax.parser(strict, { maxTagDepth: 2, lowercase: true })
      var opened = []
      var errors = []
      parser.onopentag = node => {
        opened.push(node.name)
      }
      parser.onerror = er => {
        errors.push(er.message)
        // the limit holds if the handler clears the error
        parser.error = null
      }
      assert.throws(() => parser.write('<a><b>' + tag + '<d>'), message)
      assert.deepEqual(opened, ['a', 'b'])
      assert.equal(errors.length, 1)
      assert.match(errors[0], message)
      // no more data, until a call to resume()
      assert.throws(() => parser.write('<e>'), message)
    }
  })
}

test('a stream stops at the limit', async () => {
  var stream = new sax.SAXStream(true, { maxTagDepth: 2 })
  var errors = []
  stream.onerror = er => {
    errors.push(er.message)
  }
  await assert.rejects(stream.getWriter().write('<a><b><c><d>'), message)
  assert.equal(errors.length, 1)
  assert.equal(stream.parser.tags.length, 2)
})

test('there is no limit by default', () => {
  var parser = sax.parser(true)
  parser.write('<a>'.repeat(5000))
  assert.equal(parser.tags.length, 5000)
})
