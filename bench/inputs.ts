// Test documents. A seeded random source makes them the same on each run.
const SIZE = 2_000_000

const random = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff
  return seed / 0x7fffffff
}

const words =
  'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua'.split(
    ' ',
  )

type Rand = () => number
const int = (r: Rand, n: number) => Math.floor(r() * n)
const text = (r: Rand, n: number) =>
  Array.from({ length: n }, () => words[int(r, words.length)]).join(' ')

const fill = (
  open: string,
  close: string,
  item: (r: Rand, i: number) => string,
) => {
  const r = random(42)
  const parts = [open]
  let size = 0
  for (let i = 0; size < SIZE; i++) {
    const s = item(r, i)
    parts.push(s)
    size += s.length
  }
  parts.push(close)
  return parts.join('')
}

export const inputs: Record<string, string> = {
  // many small elements, with indents
  feed: fill(
    '<?xml version="1.0"?>\n<products>\n',
    '</products>\n',
    (r, i) =>
      `  <product id="${i}">\n    <name>${text(r, 3)}</name>\n    <price currency="USD">${int(r, 1000)}.99</price>\n    <stock>${int(r, 50)}</stock>\n    <sale/>\n  </product>\n`,
  ),
  // most of the document is attributes
  svg: fill(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">\n',
    '</svg>\n',
    r =>
      `<path class="c${int(r, 9)}" d="M${int(r, 999)} ${int(r, 999)}L${int(r, 999)} ${int(r, 999)}C${int(r, 999)} ${int(r, 999)} ${int(r, 999)} ${int(r, 999)}Z" fill="#${int(r, 0xffffff).toString(16)}" stroke-width="${int(r, 9)}"/>\n`,
  ),
  // long text, few tags
  article: fill(
    '<article>\n',
    '</article>\n',
    r =>
      `<p>${text(r, 80)} <em>${text(r, 4)}</em> ${text(r, 60)} &amp; ${text(r, 20)}</p>\n`,
  ),
  // prefixes and namespace declarations
  soap: fill(
    '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>',
    '</soap:Body></soap:Envelope>',
    (r, i) =>
      `<m:Item xmlns:m="http://example.com/m"><m:Id>${i}</m:Id><m:Name xsi="a">${text(r, 2)}</m:Name></m:Item>`,
  ),
  // many entities
  entities: fill(
    '<r>\n',
    '</r>\n',
    r =>
      `<t a="x &lt; ${int(r, 99)}">${text(r, 2)} &lt;b&gt; &#${65 + int(r, 26)}; &amp; ${text(r, 1)}</t>\n`,
  ),
  // text that is not ASCII
  cjk: fill(
    '<書>\n',
    '</書>\n',
    (_, i) =>
      `<章 番号="${i}"><題>吾輩は猫である</題>名前はまだ無い。どこで生れたかとんと見当がつかぬ。</章>\n`,
  ),
  // comments and CDATA
  mixed: fill(
    '<r>\n',
    '</r>\n',
    r =>
      `<!-- ${text(r, 8)} --><code><![CDATA[if (a < b && c > d) { ${text(r, 6)} }]]></code><?pi ${text(r, 3)}?>\n`,
  ),
}
