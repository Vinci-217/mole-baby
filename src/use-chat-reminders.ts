import {useEffect,useRef} from 'react';
import {CHAT_JOURNAL_CHANGED,chatKey,dueChatReminders,readChatJournal,saveChatJournal,type ChatReminder} from './ram-chat-memory';

export function useChatReminders(petId:number|undefined,sound:boolean,onDue:(reminder:ChatReminder,alreadyNotified:boolean)=>void){
  const callback=useRef(onDue);
  callback.current=onDue;
  const alarms=useRef(new Map<string,string>());
  useEffect(()=>{
    let timeout:ReturnType<typeof setTimeout>|undefined;
    let active=true;
    function update(){
      clearTimeout(timeout);
      const now=Date.now();
      const result=petId===undefined?undefined:dueChatReminders(readChatJournal(petId),now);
      const upcoming=result?.journal.reminders?.filter(entry=>!entry.deliveredAt)??[];
      const mobile=window.mobile;
      const persisted=result?.due.length?saveChatJournal(result.journal):true;
      const due=persisted?result?.due??[]:[];
      if(mobile){
        const kept=new Set([...upcoming,...due].map(entry=>entry.id));
        for(const id of alarms.current.keys()){
          if(kept.has(id))continue;
          alarms.current.delete(id);
          void mobile.cancelReminder(id).catch(()=>{});
        }
        for(const entry of upcoming){
          const key=[entry.at,entry.text,sound].join('|');
          if(alarms.current.get(entry.id)===key)continue;
          alarms.current.set(entry.id,key);
          void mobile.scheduleReminder(entry.id,entry.at,'拉姆 · 约好的提醒',entry.text,sound)
            .then(saved=>{if(!saved)alarms.current.delete(entry.id);},()=>alarms.current.delete(entry.id));
        }
      }
      for(const entry of due){
        alarms.current.delete(entry.id);
        if(mobile){
          void mobile.wasNotified(entry.id).catch(()=>false).then(sent=>{
            if(!sent)void mobile.cancelReminder(entry.id).catch(()=>{});
            if(active)callback.current(entry,sent);
          });
        }else callback.current(entry,false);
      }
      clearTimeout(timeout);
      if(upcoming.length||!persisted){
        const delay=persisted?Math.min(...upcoming.map(entry=>entry.at-now),86400000):60000;
        timeout=setTimeout(update,delay);
      }
    }
    function queue(){clearTimeout(timeout);timeout=setTimeout(update,0);}
    function storage(event:StorageEvent){if(petId!==undefined&&(event.key===chatKey(petId)||!event.key))queue();}
    update();
    const off=window.mobile?.on('resume',queue);
    window.addEventListener(CHAT_JOURNAL_CHANGED,queue);
    window.addEventListener('ram-save-imported',queue);
    window.addEventListener('storage',storage);
    document.addEventListener('visibilitychange',queue);
    return()=>{
      active=false;
      clearTimeout(timeout);
      off?.();
      window.removeEventListener(CHAT_JOURNAL_CHANGED,queue);
      window.removeEventListener('ram-save-imported',queue);
      window.removeEventListener('storage',storage);
      document.removeEventListener('visibilitychange',queue);
    };
  },[petId,sound]);
}
