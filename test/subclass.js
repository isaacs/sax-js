import { assert, test } from 'ubqtest'
import { SAXParser } from '../src/index.ts'

test('a subclass can have handlers as methods', () => {
  const log = []
  class Names extends SAXParser {
    onready() {
      log.push('ready')
    }
    onclosetag(name) {
      log.push(name)
    }
  }
  new Names(true).write('<a><b/></a>').close()
  assert.deepEqual(log, ['ready', 'b', 'a', 'ready'])
})
