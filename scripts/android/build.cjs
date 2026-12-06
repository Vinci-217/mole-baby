#!/usr/bin/env node
'use strict';
const path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'../..');
const{runGradle}=require('./gradle.cjs');
function run(command,args,env=process.env){cp.execFileSync(command,args,{cwd:root,env,stdio:'inherit',shell:process.platform==='win32'});}
run(process.platform==='win32'?'npm.cmd':'npm',['run','build'],{...process.env,VITE_RAMU_DIRECT_CHAT:'1'});
run(process.execPath,[path.join(__dirname,'prepare-assets.cjs')]);
runGradle(['assembleDebug','testDebugUnitTest','lintDebug','--no-daemon']);
