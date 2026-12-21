import {afterEach,expect,it,vi} from 'vitest';
import {prepareFrameAtlases} from './frame-atlases';
import {loadAnimationImage} from './animation-image';

vi.mock('./animation-image',()=>({loadAnimationImage:vi.fn()}));
afterEach(()=>{vi.resetAllMocks();vi.unstubAllGlobals();});

it('abandons superseded pages without cancelling an in-flight page shared by the next animation',async()=>{
 const first={neutral:'page-1',width:64,height:32};
 const second={...first,neutral:'page-2'};
 const controller=new AbortController();
 const canvas={width:0,height:0,getContext:()=>({drawImage:vi.fn()})};
 vi.stubGlobal('window',{mobile:{}});
 vi.stubGlobal('document',{createElement:()=>canvas});
 vi.mocked(loadAnimationImage).mockImplementation(async()=>{
  controller.abort();
  return {removeAttribute:vi.fn()} as unknown as HTMLImageElement;
 });
 const previous=prepareFrameAtlases([first,second],'blue',.5,controller.signal);
 const active=prepareFrameAtlases([first],'blue',.5);
 await expect(previous).rejects.toMatchObject({name:'AbortError'});
 await expect(active).resolves.toEqual([canvas]);
 expect(loadAnimationImage).toHaveBeenCalledExactlyOnceWith(first.neutral,first);
 expect(canvas).toMatchObject({width:32,height:16});
});
