import {useEffect,useState} from 'react';
import {CHAT_JOURNAL_CHANGED,chatKey,readChatJournal} from './ram-chat-memory';

// Keep the same notes available when the chat panel closes. Never mix adoptions.
export function useCompanionJournal(petId:number|undefined){
 const [journal,setJournal]=useState(()=>petId===undefined?null:readChatJournal(petId));
 useEffect(()=>{
  if(petId===undefined){setJournal(null);return;}
  const refresh=()=>setJournal(readChatJournal(petId));
  const storage=(event:StorageEvent)=>{if(!event.key||event.key===chatKey(petId))refresh()};
  refresh();
  window.addEventListener(CHAT_JOURNAL_CHANGED,refresh);
  window.addEventListener('ram-save-imported',refresh);
  window.addEventListener('storage',storage);
  return ()=>{
   window.removeEventListener(CHAT_JOURNAL_CHANGED,refresh);
   window.removeEventListener('ram-save-imported',refresh);
   window.removeEventListener('storage',storage);
  };
 },[petId]);
 return journal?.petId===petId?journal:null;
}
