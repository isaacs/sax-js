# Benchmarks

Run `npm install` in the root folder first.

```
npm install --ignore-scripts
(cd node_modules/node-expat && npx node-gyp rebuild)
npm run bench     # compares parsers
npm run dispatch  # compares ways to deliver events and chunks
```

Options: `node run.ts --chunk=1024 --only=sax,saxes --input=feed,svg`

Each parser runs in its own process, and runs all the documents in turn. Before the timing, its output is compared with sax 1.8. The mean gives each document the same weight.

## Results

MB/s, more is better. Node 26.5.0 on macOS, strings in chunks of 64 KB, strict mode. Your numbers will differ. Compare the rows, not the values.

|                      | feed | svg | article | soap | entities | cjk   | mixed | mean |
| -------------------- | ---- | --- | ------- | ---- | -------- | ----- | ----- | ---- |
| sax v2               | 237  | 289 | 3534    | 288  | 133      | 637   | 884   | 323  |
| sax v2, no position  | 256  | 299 | 3922    | 290  | 135      | 642   | 951   | 334  |
| sax 1.8              | 39   | 43  | 140     | 37   | 36       | 83    | 83    | 52   |
| sax 1.8, no position | 41   | 48  | 194     | 41   | 40       | 93    | 98    | 58   |
| saxes                | 126  | 119 | 310     | 122  | 94       | 264   | 242   | 151  |
| saxes, no position   | 129  | 117 | 309     | 122  | 92       | 266   | 245   | 151  |
| easysax              | 239  | 297 | 1433    | 288  | 79       | error | 1097  | -    |

easysax does not track the position, and does not check that close tags match, unless `strict` is set. It does not accept tag names that are not ASCII, so it fails on `cjk`.

### The cost of `position`

By default, sax counts lines, so that errors can say where they are. With `position: false` it does not. The gain depends on the document:

- `article`, `feed` and `mixed`: 2% to 11%. They have many line breaks, or little markup for their size.
- `svg`, `soap`, `entities` and `cjk`: less than 5%, often nothing.

sax only counts lines when it needs them, or after each 1 MB of input. These documents are 2 MB to 5 MB. A longer one can gain a little more.

Turn it off if you parse documents that you trust to be correct, and need the speed. Otherwise leave it on: without it, an error message has no line, column or character.
