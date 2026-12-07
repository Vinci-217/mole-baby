const {existsSync}=require('node:fs');
const {basename,dirname,join}=require('node:path');
const {pathToFileURL}=require('node:url');

function importAppModule(filename){
 const appDirectory=dirname(__dirname);
 const unpacked=join(appDirectory+'.unpacked',basename(__dirname),filename);
 // Electron 22's ESM resolver needs the real file beside the ASAR archive.
 const entry=basename(appDirectory)==='app.asar'&&existsSync(unpacked)?unpacked:join(__dirname,filename);
 return import(pathToFileURL(entry).href);
}

module.exports={importAppModule};
