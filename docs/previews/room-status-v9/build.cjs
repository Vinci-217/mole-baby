const fs=require("fs"),root="../../../",a=root+"dist/assets/",r=a+"original/",assets={}
process.chdir(__dirname)
const read=f=>fs.readFileSync(f,'utf8')
function add(k,p){assets[k]='data:image/'+p.split('.').pop()+';base64,'+fs.readFileSync(p).toString('base64')}
for(const k of ['navigation','history','rules','memories'])add(k,root+'src/assets/room-nav/'+k+'.png')
for(const [folder,names] of Object.entries({ui:'icon-food icon-water icon-clean icon-happy icon-bottle status-health status-sleep icon-cap sprout icon-clock icon-medal icon-book-large',pets:'middle-pink-idle junior-pink-idle senior-pink-idle classic-pink-idle','room-icons':'settings mole-bean',wardrobe:'party-cap flower-crown wizard-cap sport-goggles','scenes':'ramu-home'})){
 for(const k of names.split(' '))add(k,r+folder+'/'+k+'.webp')
}
for(const k of ['magic','language','wind','ice'])add(k,a+'generated/school/icons/'+k+'.webp')
for(const k of ['mask','neutral'])add(k,r+'daily-frames/middle-pet/'+k+'-0.webp')
for(const em of ['joy','grumpy'])for(const k of ['mask','neutral'])add(em+k,r+'emotions/middle-'+em+'-'+k+'.webp')
const clip=JSON.parse(read(root+'public/assets/original/daily-frames/middle-pet/clip.json')),emotions=JSON.parse(read(r+'emotions/runtime.json')).forms.middle
const lines=read(root+'src/catalog.ts').split('\n')
const items=[18,25,10,7,20,1,19,43,30,44,47,70,2,21,14,28,73,3,9,22,24,29,5,4,23].map((n,i)=>{
 const id=180000+n;add(id,r+'items/'+id+'.webp')
 const line=lines.find(s=>s.includes("id: '"+id+"', sourceId:"))
 if(!line)return {id,name:n===4?'运动足球':'魔法弹簧',cat:4,cost:n===4?800:1200,add:[0,0,0,n===4?15:30,0,0],qty:n===4?1:0}
 const num=k=>Number(line.match(new RegExp(k+': ([0-9]+)'))?.[1]||0)
 return {id,name:line.match(/name: '([^']+)'/)[1],cat:['food','drink','clean','medicine'].indexOf(line.match(/category: '([^']+)'/)[1]),cost:num('price'),add:['hunger','thirst','cleanliness','happiness','health','energy'].map(num),qty:i===22?1:([3,2,5,2,1,3,2,1,0,0,0,0][i]??(i%3+1))}
})
const template=read('main.html').replace('/*STYLE*/',()=>read('style.css')).replace('/*DATA*/',()=>'const {assets,clip,emotions,items}='+JSON.stringify({assets,clip,emotions,items})+';').replace('/*APP*/',()=>read('app.js'))
fs.writeFileSync('tabs.html',template)
console.log(template.length,items.map(t=>[t.name,t.cat,t.cost,t.add.filter(Boolean).join('+')].join(' ')).join(', '))
