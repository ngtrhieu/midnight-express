// A tiny static server, so there is nothing to install.
// PUT is only honoured under /assets/ when BAKE=1: that is how the light baker saves its result.
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { join, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

export function serve(port, { bake = false } = {}) {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[\\/]+/, '');
    const file = join(root, path || 'index.html');
    try {
      if (!file.startsWith(root) || path.split(sep).some((p) => p.startsWith('.'))) throw new Error('no');
      if (req.method === 'PUT') {
        if (!bake || !path.startsWith('assets' + sep)) throw new Error('no');
        const chunks = [];
        for await (const c of req) chunks.push(c);
        await writeFile(file, Buffer.concat(chunks));
        return res.writeHead(204).end();
      }
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4190;
  await serve(port, { bake: process.env.BAKE === '1' });
  console.log(`http://localhost:${port}`);
}
