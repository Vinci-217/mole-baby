import {useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import type {GameState} from '../game';
import {DIARY_LIMIT,NOTE_LENGTH,PAGE_LENGTH,TITLE_LENGTH,type DiaryChange,type DiaryEntry,type PageDraft} from '../ram-diary';
import './RamDiaryBook.css';

const art=(id:string)=>'./assets/original/ram-diary/'+id+'.webp';
const paper={pink:'粉色',green:'绿色',blue:'蓝色',yellow:'黄色'} as const;
const captions=['拉姆小调皮','悄悄告诉你','飘落流星雨','校园ABC'];
const moods=['开心','生气','难过','满足'];
const zero=(n:number)=>String(n).padStart(2,'0');
const date=(at:number)=>{
  const day=new Date(at);
  return [String(day.getFullYear()),zero(day.getMonth()+1),zero(day.getDate())];
};
const author=(entry:DiaryEntry)=>entry.author==='ram'?'拉姆 · '+entry.name:'小摩尔';
const empty=():PageDraft=>({title:'',text:'',mood:0,tone:'pink',notes:captions.map(()=>'')});
function samePage(a:PageDraft,b:PageDraft){
  return a.text.trim()===b.text&&a.title.trim()===b.title&&a.mood===b.mood&&a.tone===b.tone
    &&a.notes.every((note,i)=>note.trim()===b.notes[i]);
}
type View='cover'|'home'|'contents'|'read'|'write';
type Ask='delete'|'clear'|'leave'|'close';
const prompts={delete:'删除这篇日记吗？',clear:'清空当前填写的内容吗？',leave:'放弃未保存的修改吗？',close:'日记还没保存，确定关闭吗？'};
type Props={pet:GameState;onChange:(change:DiaryChange)=>boolean;onClose:()=>void};

export default function RamDiaryBook({pet,onChange,onClose}:Props){
  const book=useRef<HTMLDialogElement>(null);
  const pages=pet.diary?.entries??[],locked=Boolean(pet.diary?.locked);
  const [view,show]=useState<View>('cover');
  const [selected,select]=useState<number>();
  const [sheet,setSheet]=useState(0);
  const [draft,setDraft]=useState(empty);
  const [ask,confirm]=useState<Ask>();
  const [error,warn]=useState('');
  const entry=pages.find(page=>page.at===selected);
  const writing=view==='write';
  const fields=writing?draft:entry;
  const dirty=writing&&!samePage(draft,entry??empty());
  const [year,month,day]=date(entry?.at??Date.now());
  const contentPage=Math.min(sheet,Math.max(0,Math.ceil(pages.length/12)-1));
  const totalPages=Math.max(1,Math.ceil(pages.length/12));

  useEffect(()=>{
    const dialog=book.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  useEffect(()=>{
    const dialog=book.current!;
    if(ask)dialog.querySelector<HTMLButtonElement>('.journal-prompt button')?.focus();
    else if(writing)dialog.querySelector<HTMLInputElement>('.journal-title')?.focus();
    else dialog.focus();
  },[view,ask,writing]);

  function go(next:View){
    confirm(undefined);warn('');show(next);
  }
  function close(){
    if(ask){confirm(undefined);return;}
    if(dirty)confirm('close');else onClose();
  }
  function start(page?:DiaryEntry){
    if(locked||page?.locked){warn('先解除保护，再写日记吧。');return;}
    if(!page&&pages.length>=DIARY_LIMIT){warn('日记本已经写满啦。');return;}
    select(page?.at);setDraft(page??empty());go('write');
  }
  function back(){
    if(dirty){confirm('leave');return;}
    go(writing?(entry?'read':'home'):'contents');
  }
  function accept(){
    confirm(undefined);
    if(ask==='delete'&&entry){
      if(onChange({kind:'delete',at:entry.at}))go('contents');
    }else if(ask==='clear')setDraft(empty());
    else if(ask==='leave')go(entry?'read':'home');
    else if(ask==='close')onClose();
  }
  function save(){
    if(!draft.text.trim()){warn('写点今天的故事吧。');return;}
    if(entry&&!dirty){go('read');return;}
    if(onChange({kind:'save',draft,at:entry?.at})){
      if(!entry)setSheet(0);
      go('contents');
    }else warn('没有保存，请检查正文和日记保护状态。');
  }
  function patch(change:Partial<PageDraft>){warn('');setDraft({...draft,...change})}
  function openContents(){setSheet(0);go('contents')}
  const home=view==='home';
  const previous=home?'合上日记':contentPage?'目录上一页':'返回日记首页';
  const next=home?'翻到读日记':'目录下一页';
  const face=view==='read'||view==='write'?'write'+(fields?.tone==='pink'?'':'-'+fields?.tone):view;
  const lockLabel=locked?'解除整本保护':'锁住整本日记';
  const spread=view!=='cover';
  return <dialog ref={book} className="ram-journal" aria-label="拉姆日记" data-view={view}
    onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===book.current)close()}}>
    <div className="journal-stage" key={view}>
      <img src={art(face)} className="journal-paper" alt="" draggable={false}/>
      <button className="journal-hit journal-close" aria-label="关闭面板" title="关闭日记" onClick={close}/>
      {!spread&&<button className="journal-hit journal-cover" aria-label="打开拉姆日记" title="打开拉姆日记" onClick={()=>go('home')}/>}
      {view==='home'&&<>
        <button className="journal-hit journal-book-lock" aria-label={lockLabel} aria-pressed={locked}
          title={lockLabel+' · 防止手动改写或删除'} onClick={()=>{warn('');onChange({kind:'lock'})}}>
          {locked&&<span>解除整本保护</span>}
        </button>
        <button className="journal-hit journal-pen" aria-label="羽毛笔写日记" title="写日记" onClick={()=>start()}/>
        <button className="journal-hit journal-write" aria-label="写日记" onClick={()=>start()}/>
        <button className="journal-hit journal-read" aria-label="读日记" onClick={openContents}/>
      </>}
      {(home||view==='contents')&&<>
        <button className="journal-hit journal-prev" aria-label={previous} title={previous}
          onClick={()=>home?go('cover'):contentPage?setSheet(contentPage-1):go('home')}><ChevronLeft/></button>
        <button className="journal-hit journal-next" aria-label={next} title={next} disabled={!home&&contentPage+1>=totalPages}
          onClick={()=>home?openContents():setSheet(contentPage+1)}><ChevronRight/></button>
      </>}
      {view==='contents'&&<>
        <nav key={contentPage} className="journal-catalogue" aria-label="日记目录">
          {pages.slice(contentPage*12,(contentPage+1)*12).map(page=>
            <button key={page.at} title={page.title+' · '+author(page)} onClick={()=>{select(page.at);go('read')}}>
              <span className="journal-byline">{page.locked||locked?'已锁':page.author==='ram'?'拉姆':'摩尔'}</span>
              <span>{page.title}</span><time>{date(page.at).join('/')}</time>
            </button>)}
        </nav>
        {!pages.length&&<p className="journal-empty">还没有日记</p>}
      </>}
      {fields&&(view==='write'||view==='read')&&<>
        <div className="journal-date"><span>{year}</span><span>{month}</span><span>{day}</span></div>
        <button className="journal-hit journal-page-lock" disabled={locked||!entry||writing} aria-pressed={!!(entry?.locked||locked)}
          aria-label={entry?.locked?'解除单篇保护':'锁住这篇日记'} title={locked?'整本已保护':writing?'保存后可以保护日记':entry?.locked?'解锁这篇日记':'保护这篇日记'}
          onClick={()=>entry&&onChange({kind:'lock',at:entry.at})}>
          {(entry?.locked||locked)&&<span>已锁</span>}
        </button>
        <button className="journal-hit journal-mood" disabled={!writing} aria-label={'今天的心情 · '+moods[fields.mood]}
          title={writing?'点击切换心情':moods[fields.mood]} onClick={()=>patch({mood:(fields.mood+1)%moods.length})}>
          <img alt="" draggable={false} src={art('mood-'+fields.mood)}/>
        </button>
        <div className="journal-fields" data-tone={fields.tone}>
          <label className="journal-subject"><span>题目</span>
            <input aria-label="日记题目" className="journal-title" readOnly={!writing} value={fields.title}
              maxLength={TITLE_LENGTH} placeholder="写个题目" onChange={e=>patch({title:e.target.value})}/>
          </label>
          <span className="journal-signature" title={entry?author(entry):'小摩尔'}>{entry?author(entry):'小摩尔'}</span>
          {captions.map((name,i)=><label key={name} className={'journal-cloud note-'+i}><span>{name}</span>
            <input aria-label={name} readOnly={!writing} value={fields.notes[i]} maxLength={NOTE_LENGTH} title={fields.notes[i]||name}
              onChange={e=>patch({notes:fields.notes.map((note,n)=>i===n?e.target.value:note)})}/>
          </label>)}
          {writing?<textarea aria-label="日记正文" className="journal-lines" value={draft.text} maxLength={PAGE_LENGTH}
            placeholder="今天发生了什么？" onChange={e=>patch({text:e.target.value})}/>:
            <div className="journal-lines" tabIndex={0}>{entry?.text}</div>}
          {writing&&<div className="journal-colors" aria-label="日记纸颜色">
            {(Object.keys(paper) as PageDraft['tone'][]).map(tone=>
              <button key={tone} className={'paper-'+tone} title={paper[tone]} aria-label={paper[tone]} aria-pressed={tone===fields.tone}
                onClick={()=>patch({tone})}/>)}
          </div>}
          <footer className="journal-tools">
            {writing?<><button onClick={save} aria-label="保存日记"><img alt="" src={art('save')}/></button>
              <button onClick={()=>confirm('clear')} aria-label="清空"><img alt="" src={art('clear')}/></button></>:
              <><button onClick={()=>start(entry)} disabled={locked||entry?.locked||entry?.author==='ram'}
                title={entry?.author==='ram'?'拉姆写的日记保留原文':'编辑'} aria-label="编辑"><img alt="" src={art('edit')}/></button>
              <button onClick={()=>confirm('delete')} disabled={locked||entry?.locked} aria-label="删除"><img alt="" src={art('delete')}/></button></>}
            <button onClick={back} aria-label="返回"><img alt="" src={art('back')}/></button>
          </footer>
        </div>
      </>}
      {error&&<button className="journal-alert" role="alert" onClick={()=>warn('')}>{error}</button>}
      {ask&&<div className="journal-veil" onKeyDown={e=>{if(e.key==='Tab'){
        e.preventDefault();const buttons=e.currentTarget.querySelectorAll('button');
        buttons[document.activeElement===buttons[0]?1:0].focus();
      }}}>
        <div className="journal-prompt" role="alertdialog" aria-label={prompts[ask]}>
          <p>{prompts[ask]}</p><button onClick={()=>confirm(undefined)}>取消</button><button onClick={accept}>确定</button>
        </div>
      </div>}
    </div>
  </dialog>;
}
