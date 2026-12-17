import process from 'node:process'
import { assert, test } from 'ubqtest'
import * as sax from '../src/index.ts'

test('cdata-mega', () => {
  var bytesInMiB = 1024 * 1024
  var cdataSize = 1 * bytesInMiB
  var expectedUpperBound = cdataSize * 2
  var cdataContent = 'X'.repeat(cdataSize)
  var xml = '<r><![CDATA[' + cdataContent + ']]></r>'

  var memoryUsageBefore = process.memoryUsage().heapUsed

  var parser = sax.parser()
  var parsedCData = null
  parser.oncdata = c => {
    parsedCData = c
  }
  parser.write(xml).close()
  var memoryUsageDiff = process.memoryUsage().heapUsed - memoryUsageBefore

  assert.equal(parsedCData, cdataContent)
  assert(
    memoryUsageDiff < expectedUpperBound,
    'Expected at most ' +
      expectedUpperBound / bytesInMiB +
      ' MiB to be allocated, was ' +
      memoryUsageDiff / bytesInMiB,
  )
})
