import {afterEach,it,expect,vi} from 'vitest';
import {localRendererPolicy} from './renderer-policy';

function renderPolicy(web:string,android:string){
 vi.stubEnv('VITE_WEB_APP',web);vi.stubEnv('VITE_RAMU_DIRECT_CHAT',android);
 const transform=localRendererPolicy().transformIndexHtml as (html:string)=>string;
 return transform('<html><head></head><body></body></html>');
}

afterEach(()=>vi.unstubAllEnvs());

it('lets local original preloads use their read-only protocol while retaining closed network/script policies',()=>{
 const html=renderPolicy('0','0');
 expect(html).toContain("connect-src 'self' ram-original:;");
 expect(html).toContain("script-src 'self';");
 expect(html).toContain("frame-src 'self' ram-original:;");
 expect(html).not.toContain('https:');expect(html).not.toContain("'unsafe-eval'");
});

it('supports HTTPS chat on Android and adds HTTP loopback only for the web app',()=>{
 const android=renderPolicy('0','1');
 expect(android).toContain("connect-src 'self' ram-original: https:;");
 expect(android).not.toContain('http://');
 const web=renderPolicy('1','0');
 expect(web).toContain("connect-src 'self' ram-original: https: http://localhost:* http://127.0.0.1:* http://[::1]:*;");
 expect(web).toContain('manifest.webmanifest');
});
