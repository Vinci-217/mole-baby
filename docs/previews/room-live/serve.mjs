import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const server = await createServer({
  root,
  server: {host:'127.0.0.1', port:11997, strictPort:true, hmr:false, cors:false},
  optimizeDeps: {entries:['docs/previews/room-live/preview.tsx']},
  plugins: [{
    name:'room-review-only',
    transformIndexHtml: {order:'pre', handler(html) {
      return html.replace('/src/main.tsx','/docs/previews/room-live/preview.tsx')
        .replace('<title>拉姆</title>','<title>拉姆小屋 · 项目交互预览（刷新重置）</title>');
    }},
  }],
});
await server.listen();
server.printUrls();
