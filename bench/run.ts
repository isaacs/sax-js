// usage: node run.ts [--chunk=65536] [--only=name,name] [--input=a,b]
import { spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { inputs } from './inputs.ts'
import { floors, parsers, Result } from './parsers.ts'

const { values: opt } = parseArgs({
  options: {
    chunk: { type: 'string', default: '65536' },
    only: { type: 'string' },
    input: { type: 'string' },
    child: { type: 'string' },
    json: { type: 'boolean' },
  },
})
const chunkSize = Number(opt.chunk)
const all = [...parsers, ...floors]
const names = opt.input?.split(',') ?? Object.keys(inputs)

const split = (s: string, kind: 'string' | 'bytes') => {
  const data = kind === 'bytes' ? Buffer.from(s) : s
  const chunks: (string | Buffer)[] = []
  for (let i = 0; i < data.length; i += chunkSize) {
    chunks.push(
      typeof data === 'string'
        ? // make a flat copy, as a file read would give
          Buffer.from(data.slice(i, i + chunkSize), 'utf16le').toString(
            'utf16le',
          )
        : data.subarray(i, i + chunkSize),
    )
  }
  return chunks
}

// Compare content, but not how it was split, or white space in text.
const digest = (r: Result) =>
  [r.opens, r.closes, r.attrs, r.keep!.join('').replace(/\s+/g, '')].join()

if (opt.child) {
  const parser = all.find(p => p.name === opt.child)!
  const parse = await parser.load()
  const docs = names.map(n => split(inputs[n]!, parser.input))
  const isFloor = floors.includes(parser)
  const out: Record<
    string,
    { mbs: number; same: boolean; error?: string }
  > = {}

  const reference = await parsers[0]!.load()
  const usable = docs.map((chunks, i) => {
    const r = new Result()
    r.keep = []
    try {
      parse(chunks, r)
      if (isFloor) return true
      const expect = new Result()
      expect.keep = []
      // the reference runs in this process only one time, for content
      reference([inputs[names[i]!]], expect)
      const same = digest(r) === digest(expect)
      out[names[i]!] = { mbs: 0, same }
      return true
    } catch (er) {
      out[names[i]!] = { mbs: 0, same: false, error: String(er) }
      return false
    }
  })

  // Run all the documents in turn, so that the JIT can not fit the code to
  // only one of them.
  const times: number[][] = docs.map(() => [])
  const start = performance.now()
  let round = 0
  while (round < 12 || performance.now() - start < 6000) {
    for (let i = 0; i < docs.length; i++) {
      if (!usable[i]) continue
      const r = new Result()
      const t = performance.now()
      parse(docs[i]!, r)
      const ms = performance.now() - t
      if (round >= 4) times[i]!.push(ms)
    }
    round++
  }
  times.forEach((t, i) => {
    if (!t.length) return
    t.sort((a, b) => a - b)
    const ms = t[t.length >> 1]!
    const mb = Buffer.byteLength(inputs[names[i]!]!) / 1e6
    const name = names[i]!
    out[name] = {
      ...(out[name] ?? { same: true }),
      mbs: Math.round(mb / (ms / 1000)),
    }
  })
  console.log(JSON.stringify(out))
} else {
  const only = opt.only?.split(',')
  const rows: string[][] = []
  for (const p of all) {
    if (only && !only.some(o => p.name.includes(o))) continue
    const args = [
      import.meta.filename,
      '--child=' + p.name,
      '--chunk=' + chunkSize,
      '--input=' + names.join(','),
    ]
    const res = spawnSync(process.execPath, args, { encoding: 'utf8' })
    if (res.status !== 0) {
      console.error(p.name + ' failed\n' + res.stderr)
      continue
    }
    const out = JSON.parse(res.stdout.trim().split('\n').at(-1)!)
    const speeds = names.map(n => out[n].mbs as number)
    // the mean of all documents, each with the same weight
    const mean =
      speeds.length / speeds.reduce((sum, s) => sum + 1 / (s || NaN), 0)
    rows.push([
      p.name,
      ...names.map(n =>
        out[n].error ? 'error' : out[n].mbs + (out[n].same ? '' : '*'),
      ),
      Number.isNaN(mean) ? '-' : String(Math.round(mean)),
      p.skips ?? '',
    ])
    if (process.env.DEBUG) console.error(p.name, out)
  }
  const head = ['MB/s, more is better', ...names, 'mean', 'does not do']
  const table = [head, ...rows]
  const widths = head.map((_, c) =>
    Math.max(...table.map(row => row[c]!.length)),
  )
  console.log(
    `node ${process.version}, chunks of ${chunkSize}, * = content not the same as sax 1.8\n`,
  )
  for (const row of table) {
    console.log(
      row
        .map((v, c) =>
          c === 0 || c === head.length - 1
            ? v.padEnd(widths[c]!)
            : v.padStart(widths[c]!),
        )
        .join('  ')
        .trimEnd(),
    )
  }
}
