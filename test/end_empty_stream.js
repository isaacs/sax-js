import { assert, test } from 'ubqtest'
import * as sax from '../src/index.ts'

test('end empty stream', async () => {
  var stream = new sax.SAXStream()
  var ended = false
  stream.onend = () => {
    ended = true
  }
  await stream.getWriter().close()
  assert(ended)
})
