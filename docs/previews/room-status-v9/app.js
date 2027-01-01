const $=id=>document.getElementById(id), esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const art=(id,c='')=>`<img class="${c}" src="${assets[id]}" alt="" draggable="false">`;
const svg=(d,w=17)=>`<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const pencil=svg('M15 5l4 4M4 16L17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1z',16),calendar=svg('M5 4h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M3 9h18M8 2v4M16 2v4M12 18l-3-3a2 2 0 0 1 3-2 2 2 0 0 1 3 2z');
const labels=['状态','背包','商店','衣橱','游戏','成长','学院','聊天','回忆','设置'],titles=['我的拉姆','拉姆的背包','拉姆用品商店','拉姆小衣橱','小屋游戏','一起长大','拉姆学院','和拉姆聊天','照料回忆','小屋设置'];
const links=['status','bag','shop','closet','games','growth','school','chat','memories','settings'],icons=['status-health',null,null,'icon-cap',180004,'sprout',null,null,'memories','settings'];
const stats=['饱食','水分','清洁','心情','健康','精力'],pic=['icon-food','icon-water','icon-clean','icon-happy','status-health','status-sleep'],cats=['食物','饮品','清洁','药水','玩具'],catPic=[...pic.slice(0,3),'icon-bottle',180004];
const scenarios=['日常','开心','低落','困倦'],wardrobe=['party-cap','flower-crown','wizard-cap','sport-goggles'],initial=items.map(t=>t.qty);
document.body.style.setProperty('--nav','url('+assets.navigation+')');document.body.style.setProperty('--bg','url('+assets['ramu-home']+')');
let current,selected,cat,mode,pet,points,coins,logs,reply,hat,messages,prefs,toastTimer,serial=0;
function reset(){
 selected=180018;cat=0;mode=0;pet='小拉姆';points=[62,74,88,78,96,85];coins=1000;hat=-1;reply='';
 items.forEach((t,i)=>t.qty=initial[i]);logs=[['今天 09:20','喝了麦香牛奶','水分 +20','180002'],['今天 08:30','陪拉姆玩足球','心情 +15','180004']];
 messages=[[false,'今天想和你一起晒晒太阳。']];prefs=[true,true,false];
}
function toast(s){clearTimeout(toastTimer);$('toast').textContent=s;toastTimer=setTimeout(()=>$('toast').textContent='',2300)}
function modal(title,content){$('modal').innerHTML=`<header><h1>${title}</h1><button data-act="close" class="close" aria-label="关闭详情">×</button></header><div class="body">${content}</div>`;$('modal').setAttribute('aria-label',title);$('modal').showModal()}
function nav(i){return labels.map((l,k)=>`<button data-act="go" data-i="${k}" aria-label="${l}" data-tip="${l}" ${k===i?'aria-current="page"':''}><span class="ico n${k}">${icons[k]?art(icons[k]):''}</span></button>`).join('')}
function portrait(home=false){return `<button class="portrait" data-act="${home?'go':'pet'}" data-i="0" aria-label="${home?'查看状态':'摸摸拉姆'}">${art('middle-pink-idle','pet')}${hat<0?'':art(wardrobe[hat],'wear '+wardrobe[hat])}${home?'<strong>'+esc(pet)+'</strong>':''}</button>`}
const coinsView=()=>`<span class="coins">${art('mole-bean')}${coins.toLocaleString('zh-CN')}</span>`;
const meter=n=>`<span class="track ${n<40?'low':''}"><i style="width:${n}%"></i></span>`;
const feeling=()=>points[5]<30?'有点困了':points[3]<40?'心情低落':points[3]>=85?'很开心':'状态很好';
function status(){
 return `<div class="wrap"><div class="profile">${portrait()}<div class="identity"><button class="name" data-act="edit" aria-label="修改名字">${esc(pet)} ${pencil}</button><p>中级拉姆 · ${feeling()}</p><span class="date">${calendar} 相识于 2026.12.31</span></div>
 ${reply?'<div class="reply" role="status">'+reply+'</div>':''}
 <button data-act="mood" aria-label="回应心情" data-tip="回应心情" aria-expanded="${!!reply}" class="mood">${art('icon-happy')}</button></div>
 <div class="stats">${stats.map((s,i)=>`<div class="stat">${art(pic[i])}${s}${meter(points[i])}<b>${points[i]}</b></div>`).join('')}</div>
 <div class="actions"><button data-act="rules" data-tip="状态规则" aria-label="状态规则">${art('rules')}</button><button data-act="history" data-tip="变化记录" aria-label="变化记录">${art('history')}</button></div></div>`
}
function changes(add,actual=false){return add.map((d,i)=>d?stats[i]+' +'+d:'').filter(Boolean).join(' · ')||(actual?'已满':'')}
function apply(add,why,icon){
 const delta=add.map((n,i)=>Math.min(n,100-points[i]));points=points.map((v,i)=>v+delta[i]);
 if(delta.some(Boolean))logs.unshift(['今天 '+new Date().toTimeString().slice(0,5),why,changes(delta),icon]);return delta
}
function bag(shop){
 const list=items.filter(t=>t.cat===cat&&(shop||t.qty)),t=list.find(t=>t.id===selected)||list[0];selected=t?.id;
 const slots=list.map(o=>`<button data-act="pick" data-i="${o.id}" aria-pressed="${o===t}" class="tile ${o===t?'sel':''}">${art(o.id)}<span>${o.name}</span><b>${shop?'':('×'+o.qty)}</b></button>`).join('');
 const effect=t?changes(t.add):'';
 const detail=t?`${art(t.id)}<div class="desc"><b>${t.name}</b> <small>${shop?'· 已有 '+t.qty:t.cat===4?'· 可重复使用':'× '+t.qty}</small><p>${effect}</p></div>${shop?coinsView():''}<button class="btn" data-act="use" ${shop&&((t.cat===4&&t.qty)||t.cost>coins)?'disabled':''}>${shop?(t.cat===4&&t.qty?'已拥有':t.cost>coins?'摩尔豆不足':'购买 · '+t.cost+' 豆'):['喂食','喂饮品','清洁','使用','玩一会儿'][cat]}</button>`:`<div class="desc">背包里暂时没有${cats[cat]}。</div><button class="btn" data-act="go" data-i="2">去商店</button>`;
 return `<div class="bag"><div class="slots">${slots}${'<div class="tile empty"></div>'.repeat(12-list.length)}</div><div class="cats">${cats.map((l,i)=>`<button data-act="cat" data-i="${i}" aria-pressed="${i===cat}" class="cat ${i===cat?'sel':''}">${art(catPic[i])}${l}</button>`).join('')}</div><div class="detail">${detail}</div></div>`
}
function use(){
 let t=items.find(o=>o.id===selected);if(!t)return;
 if(current===2){if(coins<t.cost||(cat===4&&t.qty))return;coins-=t.cost;t.qty++;toast(t.name+' 已放入背包')}
 else{
 if(!t.qty)return;
 const delta=apply(t.add,['吃了','喝了','用过','使用了','玩了'][cat]+t.name,t.id);
 if(!delta.some(Boolean))return toast('相应状态已经满了，留到下次吧。');
 if(cat!==4)t.qty--;toast(t.name+' · '+changes(delta));reply=''
 }
 render()
}
function historyView(){return logs.map(([time,name,delta,id])=>`<div class="entry">${art(id)}<div class="desc"><b>${name}</b><small>${time}</small><p>${delta}</p></div></div>`).join('')}
function extras(){
 const choices=(arr,act)=>`<div class="choices">${arr.map(([a,b,c],i)=>`<button class="choose ${act==='hat'&&hat===i?'sel':''}" data-act="${act}" data-i="${i}">${art(a)}<span>${b}<small>${c||''}</small></span></button>`).join('')}</div>`;
 if(current===3)return `<div class="stage">${art('middle-pink-idle','pet')}${hat>=0?art(wardrobe[hat],'wear '+wardrobe[hat]):''}</div>`+choices(wardrobe.map((v,i)=>[v,['派对帽','小花冠','魔法帽','运动眼镜'][i],hat===i?'取下':'试戴']),'hat');
 if(current===4)return choices([[180004,'踢足球','心情 +15'],[180023,'跳跳弹簧','心情 +30'],['wind','追风跑','心情 +10'],['ice','冰上滑行','心情 +12']],'play');
 if(current===5)return `<h2 class="center">中级拉姆</h2><div class="row">${art('sprout','tiny')}${meter(58)}<b>320 / 420</b></div>`+choices(['junior','middle','senior','classic'].map((v,i)=>[v+'-pink-idle',['初级','中级','高级','神力'][i]+'拉姆',['已成长','当前阶段','成长值 420','成长值 840'][i]]),'stage');
 if(current===6)return choices([['language','语言课','学习表达心情'],['magic','魔法课','认识魔法道具'],['wind','风系课','了解风的力量'],['ice','冰系课','探索冰雪世界']],'study');
 if(current===7)return `<div class="log" id="log">${messages.map(([me,s])=>`<div class="msg ${me?'me':''}">${esc(s)}</div>`).join('')}</div><form id="chat" class="row"><input name="text" aria-label="聊天内容" placeholder="和${esc(pet)}说点什么…" maxlength="100" required><button class="btn">发送</button></form>`;
 if(current===8)return `<h2>我们的小日子</h2><div>${historyView()}<div class="entry">${art('sprout')}<div>初次相识<small>2026.12.31</small></div></div></div>`;
 return `<h2>小屋偏好</h2><div>${['自然小动作','小屋漫步','定时提醒'].map((s,i)=>`<div class="entry">${s}<button class="switch" role="switch" aria-checked="${prefs[i]}" aria-label="${s}" data-act="toggle" data-i="${i}"></button></div>`).join('')}</div><small>交互设计稿使用示例数据，刷新后重置。</small><button class="btn alt" data-act="reset">重置模拟数据</button>`
}
function render(){
 serial++;const home=current===-1;
 $('home').innerHTML=home?`<span class="tag">拉姆小屋</span>${coinsView()}${portrait(true)}<nav aria-label="小屋功能">${nav(-1)}</nav>`:'';
 for(let id of ['veil','panel','mode'])$(id).hidden=home;
 if(home)return;
 $('title').textContent=titles[current];$('tabs').innerHTML=nav(current);
 $('page').innerHTML=current===0?status():current<3?bag(current===2):'<div class="wrap">'+extras()+'</div>';
 if($('log'))$('log').scrollTop=$('log').scrollHeight;
 $('mode').innerHTML='<span>模拟心情</span>'+scenarios.map((s,i)=>`<button data-act="scene" data-i="${i}" aria-pressed="${mode===i}">${s}</button>`).join('')+`<button data-act="reset" class="reset" data-tip="重置模拟数据" aria-label="重置模拟数据">${svg('M4 5v6h6M4 11a8 8 0 1 1 2 7')}</button>`
}
function go(i){reply='';current=i;render();$('page').scrollTop=0}
function scene(i){mode=i;points[3]=[78,94,26,62][i];points[5]=[85,85,85,19][i];go(0);if(i!==0)respond()}
function respond(){
 reply=points[5]<30?'眼皮有点沉，我想靠着你眯一会儿。':points[3]<40?'有点闷闷的，能摸摸我的头吗？':points[3]>=85?'今天心情亮亮的！分一点开心给你。':'就这样陪着你，心里暖暖的。';
 render();if(points[5]>=30)animate(points[3]<40?'grumpy':'joy')
}
const sets={};
function atlas(id){
 if(!sets[id])sets[id]=Promise.all(['neutral','mask'].map(async key=>{const img=new Image;img.src=assets[(id==='pet'?'':id)+key];await img.decode();return img})).then(([img,mask])=>{
 const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true}),pixels=im=>{ctx.clearRect(0,0,img.width,img.height);ctx.drawImage(im,0,0);return ctx.getImageData(0,0,img.width,img.height)};
 const rgba=pixels(img),p=rgba.data,m=pixels(mask).data;
 for(let i=0;i<p.length;i+=4){if(id==='pet')p[i+3]=m[i+3];p[i]+=51*(m[i+1]+m[i+2])/255;p[i+1]-=148*(m[i]+m[i+1]+m[i+2])/255}
 ctx.putImageData(rgba,0,0);return canvas
 });return sets[id]
}
async function animate(id){
 const box=document.querySelector('#page .portrait'),token=serial;
 if(!box||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const sheet=await atlas(id);if(token!==serial)return;
 const c=document.createElement('canvas');c.width=192;c.height=208;
 box.querySelectorAll('.pet,.wear').forEach(e=>e.hidden=true);
 box.append(c);
 const ctx=c.getContext('2d'),t0=performance.now(),data=id==='pet'?clip:emotions[id];
 function frame(t){
 if(serial!==token)return;const n=Math.floor((t-t0)*24/1000);
 if(n>=data.frameMap.length){box.querySelectorAll('canvas').forEach(e=>e.remove());box.querySelectorAll('.pet,.wear').forEach(e=>e.hidden=false);return}
 const k=data.frameMap[Math.max(0,n)];ctx.clearRect(0,0,192,208);
 if(id==='pet'){
  for(const [index,x,y] of clip.poses[k]){const [,u,v,w,h]=clip.rectangles[index];ctx.drawImage(sheet,u,v,w,h,16+(x-110)*.82,17+(y-110)*.82,w*.82,h*.82)}
 }else{const [,,w,h]=data.viewport||[0,0,192,208];ctx.drawImage(sheet,k%8*w,Math.floor(k/8)*h,w,h,(192-w*208/h)/2,0,w*208/h,208)}
 requestAnimationFrame(frame)
 }frame(t0)
}
document.addEventListener('click',e=>{
 if(e.target===$('modal')){const b=e.target.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)e.target.close();return}
 const el=e.target.closest('[data-act]');if(!el)return;
 const i=Number(el.dataset.i),act=el.dataset.act;
 if(act!=='use')$('toast').textContent='';
 switch(act){
 case'go':go(i);break;
 case'home':go(-1);break;
 case'close':$('modal').close();break;
 case'reset':reset();go(0);toast('已重置模拟数据');break;
 case'scene':scene(i);break;
 case'pet':{
 const gain=apply([0,0,0,6,0,0],'摸摸拉姆','icon-happy')[3];
 reply='';render();document.querySelector('#page .portrait').insertAdjacentHTML('beforeend',`<span class="gain" role="status">${gain?'+'+gain:'已满'}</span>`);animate('pet');break}
 case'mood':if(reply){reply='';render()}else respond();break;
 case'edit':modal('修改名字',`<form id="rename"><input name="text" aria-label="拉姆的新名字" maxlength="16" required value="${esc(pet)}"><button class="btn">保存</button></form>`);$('rename').elements.text.select();break;
 case'rules':modal('状态规则',`<table><thead><tr><th>状态</th><th>醒着</th><th>睡觉</th></tr></thead><tbody>${[10,12,7,6,8].map((v,i)=>`<tr><td>${stats[i===4?5:i]}</td><td>−${v} / 4 小时</td><td>${i===4?'+10 / 分钟':'−'+[6,6,3,2][i]+' / 4 小时'}</td></tr>`).join('')}</tbody></table><p>饱食、水分和清洁都不低于 20 时，健康每小时 +2，否则每小时 −6。</p><small>设计稿只模拟操作带来的变化，不随时间扣减。</small>`);break;
 case'history':modal('变化记录',historyView());break;
 case'cat':cat=i;render();break;
 case'pick':selected=i;render();break;
 case'use':use();break;
 case'hat':hat=hat===i?-1:i;render();break;
 case'play':{const d=apply([0,0,0,[15,30,10,12][i],0,0],['踢足球','跳跳弹簧','追风跑','冰上滑行'][i],[180004,180023,'wind','ice'][i]);toast('玩耍结束 · '+changes(d,true));break}
 case'stage':modal(['初级','中级','高级','神力'][i]+'拉姆',`<div class="stage">${art(['junior','middle','senior','classic'][i]+'-pink-idle','pet')}</div><p class="center">${['离开花盆，开始探索小屋。','头顶长出了两片嫩叶。','叶片像小扇子一样展开。','可以选择不同的进化方向。'][i]}</p>`);break;
 case'study':modal('课程预览',`<div class="center">${el.innerHTML}<p>本节课预计 3 分钟。</p><button class="btn" data-act="close">知道了</button></div>`);break;
 case'toggle':prefs[i]=!prefs[i];render();break
 }
});
document.addEventListener('submit',e=>{
 e.preventDefault();let s=e.target.elements.text.value.trim();if(!s)return;
 if(e.target.id==='rename'){pet=s;$('modal').close();render()}
 else{messages.push([true,s],[false,points[3]<40?'谢谢你陪我说话，心情好些了。':points[5]<30?'等我睡醒再来陪你呀。':'我听见啦！要不要一起去玩？']);render();$('chat').elements.text.focus()}
});
document.addEventListener('keydown',e=>{
 if($('modal').open||e.isComposing)return;
 if(e.key==='Escape'){go(current===-1?0:-1);return}
 if(e.target.closest('nav')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
 e.preventDefault();const i=e.key==='Home'?0:e.key==='End'?9:(Number(e.target.dataset.i)+(e.key==='ArrowLeft'?-1:1)+10)%10;go(i);$('tabs').children[i].focus()
 }
});
function init(){const h=location.hash.slice(1);if(h==='low')scene(2);else go(h==='home'?-1:Math.max(0,links.indexOf(h)))}
window.addEventListener('hashchange',init);reset();init();
