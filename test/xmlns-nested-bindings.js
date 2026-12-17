import { assert, test } from 'ubqtest'
import * as sax from '../src/index.ts'

// Closing a tag must not walk every namespace binding in scope.
// Each element below declares one prefix, so the scope chain grows
// with the depth.
var depth = 2000
var maxMs = 2000

test('nested namespace bindings parse quickly', () => {
  var xml = ''
  for (var i = 0; i < depth; i++) {
    xml += '<a xmlns:p' + i + '="urn:' + i + '">'
  }
  xml += '</a>'.repeat(depth)

  var parser = sax.parser(true, { xmlns: true })
  var opened = []
  var closed = []
  parser.onopennamespace = ns => opened.push(ns.prefix)
  parser.onclosenamespace = ns => closed.push(ns.prefix)
  parser.onerror = er => {
    throw er
  }

  var start = Date.now()
  parser.write(xml).close()
  var ms = Date.now() - start

  assert.equal(opened.length, depth)
  assert.equal(closed.length, depth)
  assert.equal(opened[0], 'p0')
  // the innermost binding closes first
  assert.equal(closed[0], 'p' + (depth - 1))
  assert(ms < maxMs, 'took ' + ms + 'ms, expected < ' + maxMs + 'ms')
})
