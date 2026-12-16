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
