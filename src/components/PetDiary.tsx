import {useState} from 'react';
import {READING_ICON} from '../ram-study';
import memories from '../assets/room-nav/memories.png';
import {getDiary,type CompanionMemory} from '../companion-memory';
import {bubbleHistory,bubbleRounds} from '../companion-activities';
import {GameIcon} from '../desktop-games/DesktopGameLayer';
import {chatDiaryMoments,readChatJournal} from '../ram-chat-memory';
import './PetDiary.css';

export default function PetDiary({memory}:{memory:CompanionMemory}){
 const days=getDiary(memory,chatDiaryMoments(readChatJournal(Number(memory.petId)))).slice().reverse();
 const timers=memory.events.filter(e=>e.kind==='focus-timer'||e.kind==='reminder').slice().reverse();
 const now=Date.now(),history=bubbleHistory(memory.events,now);
 const [tab,setTab]=useState<'days'|'timer'|'bubbles'>('days');
 return <div className="diary-sections">
  <nav aria-label="回忆分类" className={history?'has-bubbles':undefined}>
   <button type="button" aria-pressed={tab==='days'} onClick={()=>setTab('days')}>
    <img src={memories} alt=""/><span>我们的小日子<small>{days.length} 天的回忆</small></span>
   </button>
   <button type="button" aria-pressed={tab==='timer'} onClick={()=>setTab('timer')}>
    <img src={READING_ICON} alt=""/><span>计时记录<small>{timers.length} 条记录</small></span>
   </button>
   {history&&<button type="button" aria-pressed={tab==='bubbles'} onClick={()=>setTab('bubbles')}>
    <GameIcon mode="bubbles"/><span>抓泡泡<small>最多抓到 {history.most.activity.count} 个</small></span>
   </button>}
  </nav>
  {tab==='bubbles'&&history?<section className="bubble-history" aria-label="抓泡泡记录">
   <header>
    <strong>最近一局 {history.latest.activity.count} 个</strong>
    {history.previous&&<span>上一局 {history.previous.activity.count} 个</span>}
    {history.record&&<b>新纪录！</b>}
   </header>
   <table>
    <thead><tr><th>时间</th><th>抓到</th><th>其中金泡泡</th><th>最高连击</th><th>得分</th></tr></thead>
    <tbody>{bubbleRounds(memory.events,now).reverse().map(({id,at,activity:a})=>
     <tr key={id}><td><time dateTime={new Date(at).toISOString()}>{new Date(at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})}</time></td>
      <td>{a.count}</td><td>{a.gold}</td><td>{a.combo}</td><td>{a.score}</td></tr>)}</tbody>
   </table>
  </section>:tab!=='timer'?<section className="pet-diary" aria-label="照料回忆">
   {days.length?days.map(day=><article key={day.day}><time>{day.day}</time><ul>{day.moments.map((text,i)=><li key={i}>{text}</li>)}</ul></article>):<p>喂喂饭、玩玩球，小小的日子都会记在这里。</p>}
  </section>:<section className="pet-diary timer-history" aria-label="计时记录">
   {timers.length?timers.map(event=><article key={event.id}><time>{new Date(event.at).toLocaleString('zh-CN')}</time><p>{event.detail}</p></article>):<p>看书结束后，时长会记在这里。</p>}
  </section>}
 </div>;
}
