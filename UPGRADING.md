# Upgrade from version 1 to version 2

If you use `sax.parser()` and the `on...` handlers, then most programs need no change. The handlers have the same names, get the same data, and run in the same order. The tests compare random documents with version 1.8 to check this.

## Streams

`sax.createStream()` is gone. Use `SAXStream`, which is a standard `WritableStream`.

```js
// version 1
const stream = sax.createStream(true, options)
stream.on('opentag', tag => {})
stream.on('error', er => {})
fs.createReadStream('file.xml').pipe(stream)

// version 2
const stream = new sax.SAXStream(true, options)
stream.onopentag = tag => {}
stream.onerror = er => {}
await Readable.toWeb(fs.createReadStream('file.xml')).pipeTo(stream)
```

- There is one handler for each event. There is no `on()`, `once()` or `removeListener()`.
- The stream is not readable. To copy the input to a second place, use `tee()` on the source.
- The parser is `stream.parser`, not `stream._parser`.

You can also use the parser with no stream:

```js
for await (const chunk of fs.createReadStream('file.xml'))
  parser.write(chunk)
parser.close()
```

## Other changes

- In strict mode with no `onerror` handler, `close()` throws if the document is not complete. Version 1 said nothing.
- Set the buffer limit with the `maxBufferLength` option. `sax.MAX_BUFFER_LENGTH` is now only its default value, and you can not set it.
- `SAXParser` is a class, so it needs `new`. `sax.parser()` does not.
- `parser.opt` is a copy of the options, and you can not change it. Version 1 added its defaults to your object.
- The internal fields of the parser are gone, such as `state`, `textNode`, `tagName`, `attribList`, `q` and `c`. So is `sax.STATE`. `position`, `line` and `column` are read-only.
- sax needs Node.js 22 or later, or a browser, Deno or Bun of the same age.
- Types are included. Remove `@types/sax`.
- The file `lib/sax.js` is gone. Load `sax`. To use it in a page with no build tool, load it as a module.

- An error has its place in `error.cause`, as `{ position, line, column, char }`. The message is the same as before.

## Strict mode is more strict

These are now errors. If you call `resume()` in your `onerror` handler, then the parser continues as described here.

- More than one root tag (`<a/><b/>`). The other events are the same as before.
- An attribute that is in a tag two times (`<a b="1" b="2"/>`). The first one wins, as before.
- A processing instruction with no name (`<??>`). It gives no event.
- An XML declaration (`<?xml version="1.0"?>`) that is not valid, or not at the start of the document. White space before it is an error too. This is easy to get in a template literal. Use `trim()` on the input to fix it.
- An empty document, or one with only white space.

A close tag with nothing to close (`<a></b></a>`) was an error before, and still is. But `</b>` is no longer text too.

White space is now as the XML specification says:

- Each `\r\n`, and each `\r`, becomes `\n`. This is so in text, CDATA, comments, and all other data.
- In an attribute value, each tab and line end becomes a space.
- Character references such as `&#13;` and `&#9;` still give that character.
- `position`, `line` and `column` still count the characters of the input.

Loose mode has none of these changes.

## Bugs fixed that can change what you get

- `parser.tag` is now the tag that an event is in. Before, in `ontext` it could be the next tag, and after `onopentag` it was `null`. The tag is also still in `parser.tags` for the last text in it.
- In loose mode, `<br clear />` closes the tag, and the name of the attribute has the same case as others. If an attribute is in a tag two times, then the first one wins, also if the second has no value.
- In loose mode, `</SCRIPT>` in any case, and `</script >` with white space, end a script. Before, only `</script>` did, and all that came after the others was lost.
- Bytes are decoded with the encoding that the XML declaration names, such as ISO-8859-1. Before, they were always read as UTF-8 or UTF-16.
- A `<!DOCTYPE>` no longer turns off the buffer limit.
- With `xmlns`, an attribute with no value (`<a b c="d">`) has the same fields as others. Before, it was a string in `tag.attributes`.
- With `xmlns`, names such as `constructor` are not namespace prefixes, unless the document declares them.
- `parser.write()` reads bytes that are split in the middle of a character. In strict mode, it reports an XML declaration that names a different encoding than the bytes have.
