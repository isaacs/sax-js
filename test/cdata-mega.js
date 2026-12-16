var process = require('process')
const { assert, test } = require('ubqtest')
var sax = require('../lib/sax')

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
      memoryUsageDiff / bytesInMiB
  )
})
