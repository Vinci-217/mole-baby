import {useState} from 'react'
import type {GameState} from '../game'
import ActivityCountdown from './ActivityCountdown'
import {COURSES,learned,courseIcon,activityBlockReason,type CourseId} from '../pet-school'
import {getStage} from '../game'
import {elementSkillsForCourse} from '../element-skills'
import './RamSchoolPanel.css'

function CourseIcon({id}:{id?:CourseId}){
 if(id==='english')return <span aria-hidden="true" className="course-abc"><i>A</i><i>B</i><i>C</i></span>;
 if(!id||id==='language')return <span aria-hidden="true" className="course-language">文</span>;
 return <img src={courseIcon(id)} alt=""/>;
}
export function ActivityCard({pet,onCancel}:{pet:GameState;onCancel:()=>void}){
 const a=pet.activity;if(!a)return null
 return <section className="school-activity" aria-label="当前活动">{a.kind==='restaurant'?<img alt="" src="./assets/generated/school/icons/restaurant.png"/>:<CourseIcon id={a.course}/>} <ActivityCountdown activity={a}/><button onClick={onCancel}>结束{a.kind==='restaurant'?'工作':'这一节'}</button></section>
}
export default function RamSchoolPanel({pet,onLearn,onSkill,onElementSkill,onCancel,busy=false,compact=false}:{pet:GameState;compact?:boolean;busy?:boolean;onLearn:(id:CourseId)=>void;onSkill:(id:CourseId)=>void;onElementSkill:(id:string)=>void;onCancel:()=>void}){
 const [skillCourse,setSkillCourse]=useState<CourseId>();
 if(compact&&skillCourse&&learned(pet,skillCourse)){
  const disabled=busy||getStage(pet.growth,pet.evolution)<4||pet.sleeping||Boolean(pet.activity)||Boolean(pet.outing);
  return <section className="school-panel" aria-label="已学魔法">
   <button type="button" className="quick-course-back" onClick={()=>setSkillCourse(undefined)}>‹ 返回课程</button>
   <div className="school-course-grid">{elementSkillsForCourse(skillCourse).map(skill=>
    <article key={skill.id}><button type="button" className="quick-course" disabled={disabled} onClick={()=>onElementSkill(skill.id)}>
     <CourseIcon id={skillCourse}/><strong>{skill.name}</strong>
    </button></article>
   )}</div>
  </section>
 }
 return <section className="school-panel" aria-label="拉姆学院"><ActivityCard pet={pet} onCancel={onCancel}/><div className="school-course-grid">{COURSES.filter(c=>!c.legacy).map(c=>{
  const mastered=learned(pet,c.id),stageLocked=getStage(pet.growth,pet.evolution)<c.minStage,skills=elementSkillsForCourse(c.id),reason=mastered?null:activityBlockReason(pet,'course',c.id)
  const disabled=busy||Boolean(reason)||mastered&&(pet.sleeping||Boolean(pet.activity)||Boolean(pet.outing));
  const start=()=>mastered?onSkill(c.id):onLearn(c.id);
  const label=mastered?(skills.length?'查看魔法':'展示本领'):pet.activity?.course===c.id?'学习中':skills.length?'学习'+c.skill:'上这一课';
  const singleAction=!mastered||!skills.length;
  return <article title={reason??c.skill} key={c.id} className={mastered?'graduated':''}>
   {compact?
    <button type="button" className="quick-course" disabled={disabled||stageLocked} onClick={singleAction?start:()=>setSkillCourse(c.id)} aria-label={c.name+'，'+(reason??label)} title={reason??(mastered?label:'学习'+c.name+' · '+c.minutes+' 分钟')}>
     <CourseIcon id={c.id}/><strong>{c.name.length>4?c.name.replace(/课$/,''):c.name}</strong>
    </button>:
    <><CourseIcon id={c.id}/><h4>{c.name}</h4>
     {singleAction?<button className="game-button small" disabled={disabled} onClick={start}>{label}</button>:
      <ol className="element-skill-list">{skills.map(skill=><li key={skill.id}><span>{skill.name}</span>
       <button disabled={busy||stageLocked||Boolean(pet.activity)||pet.sleeping||Boolean(pet.outing)} onClick={()=>onElementSkill(skill.id)}>变身</button>
      </li>)}</ol>}
    </>}
  </article>
 })}</div></section>
}
