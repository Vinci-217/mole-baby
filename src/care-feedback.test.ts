import {describe,it,expect} from 'vitest'
import {care,createPet} from './game'
import {careGains,gameGains} from './care-feedback'
const now=1_800_000_000_000
function use(id:string,stats={}){const pet=createPet('小芽','red',now);Object.assign(pet.stats,stats);pet.inventory[id]=1;return {before:pet,result:care(pet,'use',id,now)}}
describe('actual care gains',()=>{
 it('shows actual capped restoration, without inventing XP',()=>{const {before,result}=use('biscuit',{hunger:94});expect(result.ok).toBe(true);expect(careGains(before,result.state,'biscuit').map(g=>[g.key,g.amount])).toEqual([['hunger',6]]);expect(result.state.growth).toBe(before.growth)})
 it('lists the universal potion’s capped gains in status order',()=>{const {before,result}=use('180005',{hunger:90,thirst:86,cleanliness:97,happiness:91,health:10,energy:83});expect(careGains(before,result.state,'180005').map(g=>[g.key,g.amount])).toEqual([['hunger',10],['thirst',14],['cleanliness',3],['happiness',9],['health',90],['energy',17]])})
 it('omits full or unchanged stats and never attaches gains to another pet',()=>{const {before,result}=use('biscuit',{hunger:100});expect(careGains(before,result.state,'biscuit')).toEqual([]);expect(careGains(before,{...result.state,createdAt:now+1},'biscuit')).toEqual([]);expect(careGains(before,result.state,'missing')).toEqual([])})
 it('announces the consumed potion colour without a fake numeric reward',()=>{const {before,result}=use('recolor-blue');expect(result.ok).toBe(true);expect(careGains(before,result.state,'recolor-blue')).toEqual([expect.objectContaining({key:'color',label:'变为蓝色'})]);expect(careGains(result.state,result.state,'recolor-blue')).toEqual([])})
})

it('shows actual game beans and capped happiness with existing icons',()=>{
 const before=createPet('小芽','red',now);before.stats.happiness=98
 const after={...before,coins:before.coins+120,stats:{...before.stats,happiness:100}}
 expect(gameGains(before,after)).toEqual([{key:'coins',label:'摩尔豆',amount:120,image:'./assets/original/ui/icon-medal.png'},{key:'happiness',label:'心情',amount:2,image:'./assets/original/ui/icon-happy.png'}])
 expect(gameGains(after,after)).toEqual([])
 expect(gameGains(before,{...after,createdAt:now+1})).toEqual([])
})

it('merges interrupted care receipts once, totals actual gains and never crosses pet identity',async()=>{
 const{mergeCareFeedback}=await import('./care-feedback'),one={id:1,petId:42,gains:[{key:'hunger',label:'饱食',amount:10,image:'food.png'}]},two={id:2,petId:42,gains:[{key:'hunger',label:'饱食',amount:3,image:'food.png'},{key:'thirst',label:'水分',amount:5,image:'water.png'}]};
 expect(mergeCareFeedback(one,two).gains.map(g=>g.amount)).toEqual([13,5]);expect(one.gains[0].amount).toBe(10);expect(mergeCareFeedback(one,{...two,petId:99})).toEqual({...two,petId:99});
})
