const fs=require('node:fs/promises'),path=require('node:path');
const {parseBlockMap,downloadDifferential}=require('./differential-download.cjs');
const {planUpdate}=require('./update-plan.cjs');
/** Keep NSIS' cache, SHA512 verification and installation pipeline while sharing
 * the resumable range transport with the Mac downloader. */
async function downloadWindowsDifference(engine,args,onPlan,transfer){
 const [fileInfo,options,installerPath,provider,oldName]=args,cache=engine.downloadedUpdateHelper;
 const oldFile=path.join(cache.cacheDir,oldName);
 let stat;try{stat=await fs.stat(oldFile)}catch{onPlan({mode:'full',reason:'baseline-missing'});return true}
 const urls=await provider.getBlockMapFiles(fileInfo.url,engine.app.version,options.updateInfoAndProvider.info.version);
 const read=async url=>parseBlockMap(await engine.httpExecutor.downloadToBuffer(url,{headers:options.requestHeaders,cancellationToken:options.cancellationToken}));
 const newMap=await read(urls[1]);if(newMap.size!==fileInfo.info.size)throw Error('New installer index size mismatch');
 let oldMap;try{oldMap=parseBlockMap(await fs.readFile(path.join(cache.cacheDir,'current.blockmap')));if(oldMap.size!==stat.size)throw Error('Cached index belongs to a different installer')}catch{oldMap=await read(urls[0])}
 if(!stat.isFile()||stat.size!==oldMap.size)throw Error('Cached installer and index do not match');
 const plan=planUpdate(oldMap,newMap);onPlan(plan);
 // Even a deliberate full download needs the new map beside the new installer
 // so the next update can use it. The upstream cache promotes it after success.
 await fs.mkdir(cache.cacheDirForPendingUpdate,{recursive:true});
 await fs.writeFile(path.join(cache.cacheDirForPendingUpdate,'current.blockmap'),require('node:zlib').gzipSync(JSON.stringify(newMap.map)));
 if(plan.mode==='full')return true;
 const controller=new AbortController(),cancel=()=>controller.abort();
 transfer.signal.throwIfAborted();
 transfer.signal.addEventListener('abort',cancel,{once:true});
 options.cancellationToken.onCancel(cancel);
 try{
  await downloadDifferential({oldFile,newFile:installerPath,oldMap,newMap,url:fileInfo.url,digest:fileInfo.info.sha512,
   digestAlgorithm:'sha512',digestEncoding:/^[a-f0-9]{128}$/i.test(fileInfo.info.sha512)?'hex':'base64',signal:controller.signal,plan,
   request:(url,settings,timeout)=>transfer.request(url,{...settings,signal:controller.signal,headers:{...options.requestHeaders,...settings.headers}},timeout),
   onProgress:p=>engine.emit('download-progress',{percent:p.percent,transferred:p.transferredBytes,total:p.totalBytes,message:p.message})});
 }finally{
  transfer.signal.removeEventListener('abort',cancel);options.cancellationToken.removeListener('cancel',cancel);
 }
 return false;
}
module.exports={downloadWindowsDifference};
