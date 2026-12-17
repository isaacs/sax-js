import { EVENTS } from './event-names.ts'
import { SAXParser } from './parser.ts'
import type { SAXHandlers, SAXOptions } from './types.ts'

export interface SAXStream<
  X extends boolean = false,
> extends SAXHandlers<X> {}

/**
 * A `WritableStream` of text or bytes, with the same handlers as the parser.
 *
 * If there is an `onerror` handler, then the stream continues after an
 * error. If not, or if the handler throws, then the stream fails.
 */
export class SAXStream<X extends boolean = false> extends WritableStream<
  string | Uint8Array
> {
  readonly parser: SAXParser<X>
  #onerror: SAXHandlers<X>['onerror']

  constructor(strict?: boolean, opt?: SAXOptions & { xmlns?: X }) {
    const parser = new SAXParser<X>(strict, opt)
    let failure: Error | undefined
    const check = () => {
      if (failure) throw failure
    }
    super({
      write(chunk) {
        parser.write(chunk)
        check()
      },
      close() {
        parser.close()
        check()
      },
    })
    this.parser = parser
    parser.onerror = er => {
      if (this.#onerror) {
        this.#onerror.call(parser, er)
        parser.resume()
      } else {
        failure ??= er
      }
    }
  }

  get onerror() {
    return this.#onerror
  }
  set onerror(handler) {
    this.#onerror = handler
  }
}

for (const event of EVENTS) {
  if (event === 'error') continue
  const name = `on${event}` as const
  Object.defineProperty(SAXStream.prototype, name, {
    get(this: SAXStream) {
      return this.parser[name]
    },
    set(this: SAXStream, handler) {
      this.parser[name] = handler
    },
    configurable: true,
  })
}
