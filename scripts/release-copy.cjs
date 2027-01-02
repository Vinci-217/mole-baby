'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');

function parseReleaseCopy(source,version){
 const text=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
 const heading=/^# v(\d+\.\d+\.\d+)(?:[ \t]+[·—-]?[ \t]*(.*))?$/;
 const blocks=text.split(/\n(?=# )/);
 const markdown=blocks[0].trim();
 const match=heading.exec(markdown.split('\n')[0]);
 if(!match||match[1]!==version||blocks.slice(1).some(block=>heading.exec(block.split('\n')[0])?.[1]===version)){
  throw Error('RELEASE_NOTES.md 首节必须是唯一的 # v'+version+'，且与 package.json 版本一致。');
 }
 const changes=markdown.split('\n').filter(line=>/^- /.test(line)).map(line=>line.slice(2).replace(/\*\*/g,'').trim());
 const notes=changes.join('\n');
 if(!changes.length||changes.some(line=>!line)||notes.length>3000||/<[^>]+>/.test(notes))
  throw Error('请使用单行「- 」条目填写本版更新说明，合计不超过 3000 字，不含 HTML。');
 const confirmation='v'+version+'-'+crypto.createHash('sha256').update(markdown).digest('hex').slice(0,16);
 return {version,title:match[2]?.trim()||'',changes,text:notes,markdown,confirmation};
}
function readReleaseCopy(root=path.resolve(__dirname,'..')){
 const version=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version;
 return parseReleaseCopy(fs.readFileSync(path.join(root,'RELEASE_NOTES.md'),'utf8'),version);
}
function verifyConfirmation(copy,confirmation,ref){
 if(ref&&ref!=='refs/heads/release/v'+copy.version&&ref!=='refs/tags/v'+copy.version)
  throw Error('发布分支或标签与更新说明的版本不一致。');
 if(confirmation!==copy.confirmation)
  throw Error('本次更新说明尚未确认或内容已修改。请运行 npm run release -- --notes 并重新审阅。');
}
function showCopy(copy){
 console.log(copy.markdown+'\n\n客户端显示内容\n'+copy.text+'\n\n请逐条核对。本人确认后，在发版命令及 Desktop build 中手动填入确认码 '+copy.confirmation);
}
if(require.main===module){
 if(process.argv[2]!=='--verify')throw Error('请使用 npm run release -- --notes 预览更新说明。');
 verifyConfirmation(readReleaseCopy(),process.env.RAMU_NOTES_CONFIRMATION,process.env.GITHUB_REF);
}
module.exports={readReleaseCopy,parseReleaseCopy,verifyConfirmation,showCopy};
