import {afterEach,expect,it,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import Ram from './Ram';

afterEach(()=>vi.unstubAllGlobals());
it('keeps sleep and dizziness above pointer drag in the rendered body and costume',()=>{
 vi.stubGlobal('window',{});
 for(const stage of [0,1,2,3,4] as const)for(const costume of [undefined,'warm-scarf']){
  for(const action of ['sleep','dizzy'] as const){
   const view=renderToStaticMarkup(<Ram stage={stage} color="blue" costume={costume} action={action}
    dragging dragTilt={12} peeking itemId="180004"/>);
   expect(view).toContain(`data-action="${action}"`);
   expect(view).not.toContain('is-dragging');
   expect(view).not.toContain('rotate(12deg)');
   expect(view).not.toContain('ram-football-frame');
  }
 }
});
