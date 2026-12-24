// Runs the light baker in Chrome and saves assets/light.bin.  usage: npm run bake -- [samples]
import { launch } from './chrome.mjs';
import { serve } from './serve.mjs';
const server = await serve(4192, { bake: true }), page = await launch();
page.onlog = (t, s) => console.log(s);
await page.goto(`http://localhost:4192/bake/bake.html?spp=${process.argv[2] || 1024}`);
const ok = await page.until('window.done === true', 3600000);
await page.close(); server.close(); process.exit(ok ? 0 : 1);
