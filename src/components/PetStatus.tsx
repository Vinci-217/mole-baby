import {WAKE_ENERGY,type GameState} from '../game';
import {NEED_RATES,STATUS_FIELDS,HEALTH_RECOVERY_PER_HOUR,HEALTH_LOSS_PER_HOUR,statusPoints} from '../pet-status';

export function StatusValues({pet}:{pet:GameState}){
 return <div className="pocket-status" aria-label="拉姆状态">{STATUS_FIELDS.map(([key,label])=>{
  const points=statusPoints(pet.stats[key]);
  return <label key={key}><span>{label}</span><progress aria-label={label} max={100} value={points}/><b>{points}</b></label>;
 })}</div>;
}
export function StatusRules({compact=false}:{compact?:boolean}){
 const hours=4;
 const restPerMinute=-NEED_RATES.asleep.energy/60;
 return <section className="pocket-rules" aria-label="状态值变化规则">
  {!compact&&<><h3>状态值怎样变化？</h3><p>所有数值为 0～100 点，按实际经过的时间变化。</p></>}
  <table><thead><tr><th>状态</th><th>醒着</th><th>睡觉</th></tr></thead><tbody>{STATUS_FIELDS.map(([key,label])=>{
   if(key==='health')return null;
   return <tr key={key}><th>{label}</th><td>−{NEED_RATES.awake[key]*hours}／{hours}小时</td><td>{key==='energy'?`+${restPerMinute}／分钟`:`−${NEED_RATES.asleep[key]*hours}／${hours}小时`}</td></tr>;
  })}</tbody></table>
  {compact ? <>
   <p>饱食、水分、清洁都 ≥ 20，健康每小时 +{HEALTH_RECOVERY_PER_HOUR}，否则 −{HEALTH_LOSS_PER_HOUR}。</p>
   <p>离线也能恢复精力，满 {WAKE_ENERGY} 自动醒来。离线最多计 24 小时。</p>
  </> : <><p>饱食、水分、清洁都不低于 20 时，健康每小时 +{HEALTH_RECOVERY_PER_HOUR}。任意一项低于 20 时每小时 −{HEALTH_LOSS_PER_HOUR}，最低为 1。</p><p>离开期间和睡觉时每分钟恢复 {restPerMinute} 点精力，最高 100。重新打开时会显示本次恢复量。精力超过 90 时不能入睡，睡到 {WAKE_ENERGY} 后自然醒来，也可以手动叫醒。小游戏结束后，拉姆才会因精力不足入睡。</p><p>其他状态离线最多结算 24 小时。用品按标注恢复，满值部分不累积。</p></>}
 </section>;
}

export function StatusHistory({pet}:{pet:GameState}){
 return <details className="status-history"><summary>最近数值增减 · 查看原因</summary>
  <p>记录保留最近40项，日常消耗合并显示。</p>
  <StatusEntries pet={pet} empty="照料、玩耍和自然变化会记录在这里。"/>
 </details>;
}

export function StatusEntries({pet,empty='暂无记录'}:{pet:GameState;empty?:string}){
 const today=new Date();
 const from=new Date(today.getFullYear(),today.getMonth(),today.getDate()-2).getTime();
 const rows=pet.statHistory?.filter(row=>row.at>=from&&row.at<=today.getTime());
 if(!rows?.length)return <p>{empty}</p>;
 return <ol>{rows.reverse().map((row,index)=>
  <li key={`${row.at}-${index}`}>
   <time>{new Date(row.at).toLocaleString('zh-CN')}</time>
   <strong>{row.reason}</strong>
   <span>{STATUS_FIELDS.filter(([key])=>row.delta[key]).map(([key,label])=>
    `${label} ${(row.delta[key]??0)>0?'+':''}${row.delta[key]}`).join(' · ')}</span>
  </li>
 )}</ol>;
}
