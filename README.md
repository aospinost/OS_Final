# OS Simulator

A PhET-style interactive web simulator for Operating Systems algorithms: CPU scheduling and
main-memory allocation (contiguous, paging, segmentation). Final project for the Operating
Systems course, Universidad del Rosario. See `CLAUDE.md` for the full spec.

## Develop

Requires Node 22 (see `.node-version`).

```sh
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest
npm run build    # type-check + production build into dist/
npm run deploy   # build + wrangler deploy (normally done by Cloudflare on push)
```

The site is 100% static and is served by Cloudflare Workers static assets (`wrangler.jsonc`).
