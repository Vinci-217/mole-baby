import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {compactAssets} from './scripts/compact-assets';
import {localRendererPolicy} from './scripts/renderer-policy';
import {runtimeAssetData} from './scripts/runtime-asset-data';
import {createRequire} from 'node:module';
const {version,title,changes}=createRequire(import.meta.url)('./scripts/release-copy.cjs').readReleaseCopy();
export default defineConfig({
 define:{__RAMU_RELEASE__:JSON.stringify({version,title,changes})},
 plugins:[localRendererPolicy(),runtimeAssetData(),compactAssets(),react()],base:'./',build:{target:'chrome80',cssTarget:'chrome80'},
 // The original client archive has hundreds of thousands of extracted files.
 // Neither dependency discovery nor HMR should crawl those research outputs.
 optimizeDeps:{entries:['index.html']},
 server:{port:5173,strictPort:true,hmr:process.env.MOLE_REVIEW_FREEZE==='1'?false:undefined,
  watch:{ignored:['**/local-assets/**','**/artifacts/**','**/research/**','**/release/**','**/dist/**']},
 },
});
