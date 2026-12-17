import { assert, test } from 'ubqtest'
import sax from '../src/index.ts'

test('a close tag in any case, or with white space, ends a script', () => {
  for (const name of [
    'script',
    'SCRIPT',
    'Script',
    'script ',
    'SCRIPT\n\t',
  ]) {
    const xml = `<a><${name}>1 < 2 </b></scripts ></${name}>x<${name}></${name}></a>`
    for (let i = 0; i <= xml.length; i++) {
      const p = sax.parser()
      const log: string[] = []
      p.onscript = s => log.push('script ' + s)
      p.ontext = s => log.push('text ' + s)
      p.onclosetag = s => log.push('close ' + s)
      p.write(xml.slice(0, i)).write(xml.slice(i)).close()
      assert.equal(p.error, null)
      assert.deepEqual(log, [
        'script 1 < 2 </b></scripts >',
        'close SCRIPT',
        'text x',
        'close SCRIPT',
        'close A',
      ])
    }
  }
})
