// Each adapter feeds chunks to one parser, and reports what it parsed to
// the same counters.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)

export class Result {
  opens = 0
  closes = 0
  attrs = 0
  attrLength = 0
  textLength = 0
  nameLength = 0
  // text and attribute values, only kept to compare parsers
  keep: string[] | null = null

  open(name: string, attributes: Record<string, string>) {
    this.opens++
    this.nameLength += name.length
    for (const key in attributes) this.attr(key, attributes[key]!)
  }
  openQualified(
    name: string,
    attributes: Record<string, { value: string }>,
  ) {
    this.opens++
    this.nameLength += name.length
    for (const key in attributes) this.attr(key, attributes[key]!.value)
  }
  attr(name: string, value: string) {
    this.attrs++
    this.nameLength += name.length
    this.attrLength += value.length
    if (this.keep) this.keep.push(name, value)
  }
  close(name: string) {
    this.closes++
    this.nameLength += name.length
  }
  text(s: string) {
    this.textLength += s.length
    if (this.keep) this.keep.push(s)
  }
}

export interface Adapter {
  name: string
  // 'bytes' parsers get Buffers, so that they do not pay to encode
  input: 'string' | 'bytes'
  // what the parser does not do, compared to sax
  skips?: string
  load(): Promise<(chunks: any[], r: Result) => void>
}

const saxV1 =
  (strict: boolean, opt: object): Adapter['load'] =>
  async () => {
    const sax = require('sax-v1')
    return (chunks, r) => {
      const p = sax.parser(strict, opt)
      p.onopentag = (t: any) => r.open(t.name, t.attributes)
      p.onclosetag = (n: string) => r.close(n)
      p.ontext = p.oncdata = (s: string) => r.text(s)
      for (const c of chunks) p.write(c)
      p.close()
    }
  }

const saxV2 =
  (strict: boolean, opt: object, dialect = 'esm'): Adapter['load'] =>
  async () => {
    const sax = await import(`../dist/${dialect}/index.js`)
    return (chunks, r) => {
      const p = sax.parser(strict, opt)
      p.onopentag = (t: any) =>
        'ns' in t
          ? r.openQualified(t.name, t.attributes)
          : r.open(t.name, t.attributes)
      p.onclosetag = (n: string) => r.close(n)
      p.ontext = p.oncdata = (s: string) => r.text(s)
      for (const c of chunks) p.write(c)
      p.close()
    }
  }

const saxes =
  (opt: object): Adapter['load'] =>
  async () => {
    const { SaxesParser } = require('saxes')
    return (chunks, r) => {
      const p = new SaxesParser(opt)
      p.on('opentag', (t: any) => r.open(t.name, t.attributes))
      p.on('closetag', (t: any) => r.close(t.name))
      p.on('text', (s: string) => r.text(s))
      p.on('cdata', (s: string) => r.text(s))
      for (const c of chunks) p.write(c)
      p.close()
    }
  }

const easysax =
  (opt: object): Adapter['load'] =>
  async () => {
    const EasySax = require('easysax')
    return (chunks, r) => {
      const p = new EasySax(opt)
      p.on('error', (m: string) => {
        throw new Error(m)
      })
      p.on('opentag', (n: string, a: any) => r.open(n, a))
      p.on('closetag', (n: string) => r.close(n))
      p.on('text', (s: string) => r.text(s))
      p.on('cdata', (s: string) => r.text(s))
      for (const c of chunks) p.write(c)
      p.end()
    }
  }

export const parsers: Adapter[] = [
  { name: 'sax 1.8', input: 'string', load: saxV1(true, {}) },
  { name: 'sax v2', input: 'string', load: saxV2(true, {}) },
  {
    name: 'sax v2, no position',
    input: 'string',
    load: saxV2(true, { position: false }),
  },
  {
    name: 'sax v2, CommonJS',
    input: 'string',
    load: saxV2(true, {}, 'commonjs'),
  },
  {
    name: 'sax v2, xmlns',
    input: 'string',
    load: saxV2(true, { xmlns: true }),
  },
  {
    name: 'sax v2, loose',
    input: 'string',
    load: saxV2(false, { lowercase: true }),
  },
  { name: 'sax v2, bytes', input: 'bytes', load: saxV2(true, {}) },
  {
    name: 'sax 1.8, no position',
    input: 'string',
    load: saxV1(true, { position: false }),
  },
  { name: 'saxes', input: 'string', load: saxes({}) },
  {
    name: 'saxes, no position',
    input: 'string',
    load: saxes({ position: false }),
  },
  {
    name: 'htmlparser2',
    input: 'string',
    skips: 'checks',
    load: async () => {
      const { Parser } = await import('htmlparser2')
      return (chunks, r) => {
        const p = new Parser(
          {
            onopentag: (n, a) => r.open(n, a),
            onclosetag: n => r.close(n),
            ontext: s => r.text(s),
          },
          { xmlMode: true, decodeEntities: true },
        )
        for (const c of chunks) p.write(c)
        p.end()
      }
    },
  },
  {
    name: 'easysax',
    input: 'string',
    skips: 'checks, position',
    load: easysax({}),
  },
  {
    name: 'easysax, strict',
    input: 'string',
    skips: 'position',
    load: easysax({ strict: true }),
  },
  {
    name: 'ltx',
    input: 'string',
    skips: 'checks, position',
    load: async () => {
      const Ltx = (await import('ltx/src/parsers/ltx.js' as string))
        .default
      return (chunks, r) => {
        const p = new Ltx()
        p.on('startElement', (n: string, a: any) => r.open(n, a))
        p.on('endElement', (n: string) => r.close(n))
        p.on('text', (s: string) => r.text(s))
        for (const c of chunks) p.write(c)
        p.end()
      }
    },
  },
  {
    name: 'node-expat (C)',
    input: 'bytes',
    load: async () => {
      const expat = require('node-expat')
      return (chunks, r) => {
        const p = new expat.Parser('UTF-8')
        p.on('startElement', (n: string, a: any) => r.open(n, a))
        p.on('endElement', (n: string) => r.close(n))
        p.on('text', (s: string) => r.text(s))
        p.on('error', (e: Error) => {
          throw e
        })
        for (const c of chunks) p.write(c)
        p.end()
      }
    },
  },
  {
    name: 'sax-wasm (Rust)',
    input: 'bytes',
    skips: 'entities, checks',
    load: async () => {
      const { SAXParser, SaxEventType: T } = require('sax-wasm')
      const wasm = readFileSync(
        require.resolve('sax-wasm/lib/sax-wasm.wasm'),
      )
      const p = new SAXParser(T.OpenTag | T.CloseTag | T.Text | T.Cdata)
      await p.prepareWasm(wasm)
      return (chunks, r) => {
        p.eventHandler = (ev: number, d: any) => {
          if (ev === T.OpenTag) {
            r.opens++
            r.nameLength += d.name.length
            for (const a of d.attributes)
              r.attr(a.name.value, a.value.value)
          } else if (ev === T.CloseTag) r.close(d.name)
          else r.text(d.value)
        }
        for (const c of chunks) p.write(c)
        p.end()
      }
    },
  },
]

// Limits, not parsers. They show how fast a scan of the input can be.
export const floors: Adapter[] = [
  {
    name: '(floor) indexOf each < and >',
    input: 'string',
    load: async () => (chunks, r) => {
      for (const c of chunks as string[]) {
        let i = 0
        while ((i = c.indexOf('<', i)) !== -1) {
          i = c.indexOf('>', i)
          if (i === -1) break
          r.opens++
        }
      }
    },
  },
  {
    name: '(floor) charCodeAt each char',
    input: 'string',
    load: async () => (chunks, r) => {
      for (const c of chunks as string[]) {
        let n = 0
        for (let i = 0; i < c.length; i++) if (c.charCodeAt(i) === 60) n++
        r.opens += n
      }
    },
  },
]
