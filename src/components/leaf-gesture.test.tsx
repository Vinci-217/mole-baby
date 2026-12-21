import {expect,it,vi,afterEach} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import Ram from './Ram';
import {getRamActionDuration} from './ram-animation';
import {gestureNames,gesturePose,leaf,leafGestures} from '../leaf-gesture';
import {animationBlockReason} from '../interaction-state';
import {isIdlePerformance} from '../idle-behavior';

afterEach(()=>vi.unstubAllGlobals());
it('shields both eyes then briefly uncovers just one before settling',()=>{
  const hide=gesturePose('shy',1600),peek=gesturePose('shy',2620);
  expect(hide.foldL).toBe(1);
  expect(hide.foldR).toBe(1);
  expect(peek.foldL).toBeLessThan(.4);
  expect(peek.foldR).toBe(1);
  expect(peek.eyeR).toBe(0);
});
it.each(gestureNames)('keeps %s finite, interruptible and registered to the same leaf roots',action=>{
  vi.stubGlobal('window',{});
  const duration=leafGestures[action].duration;
  expect(getRamActionDuration(action)).toBe(duration);
  expect(duration).toBeGreaterThanOrEqual(6000);
  expect(isIdlePerformance(action)).toBe(true);
  expect(animationBlockReason({action,timerRunning:false,careUntil:0,dizzyUntil:0})).toBeNull();
  for(let i=0;i<=180;i++){
    const p=gesturePose(action,i*duration/180);
    expect(leaf(0,p).edge.split(' C')[0]).toBe(leaf(1,p).edge.split(' C')[0]);
    expect(Object.values(p).every(Number.isFinite)).toBe(true);
  }
  const markup=(stage:1|2|3,costume?:string,sleeping=false)=>renderToStaticMarkup(
    <Ram {...{stage,costume,action,sleeping}} color="#784fca"/>);
  expect(markup(2)).toContain('rgb(120,79,202)');
  expect(markup(2,'warm-scarf')).toContain('ram-outfit-host');
  expect(markup(2,undefined,true)).not.toContain('data-action="'+action+'"');
  expect(markup(1)).not.toContain('rgb(120,79,202)');
  expect(markup(3)).not.toContain('rgb(120,79,202)');
});
it('looks first, leans later and settles without changing the old look-around',()=>{
  expect(gesturePose('curious',520).lookX).toBeGreaterThan(3);
  expect(gesturePose('curious',520).lean).toBe(0);
  expect(gesturePose('curious',1350).lean).toBeGreaterThan(5);
  expect(gesturePose('curious',3000).lookX).toBe(-4);
  expect(gesturePose('curious',7200)).toMatchObject({lean:0,question:0,lookX:0,lookY:0});
  expect(getRamActionDuration('look-around')).toBe(3600);
});
