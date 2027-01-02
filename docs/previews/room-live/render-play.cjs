// Start serve.mjs first. Run this script with --check for a disposable sample
// of each scene, or without arguments for the complete silent showreel.
const {chromium} = require('@playwright/test')
const {spawn, execFileSync} = require('node:child_process')
const {once} = require('node:events')
const {mkdirSync, renameSync, rmSync} = require('node:fs')
const {tmpdir} = require('node:os')
const path = require('node:path')
const {pipeline} = require('node:stream/promises')

const check = process.argv.includes('--check')
const origin = 'http://127.0.0.1:11997'
const stage = origin+'/docs/previews/room-live/play/'
const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'
const directory = check ? tmpdir() : path.resolve(__dirname,'../../../artifacts/room-live')
const output = path.join(directory,'play-showreel.mp4')
const temp = path.join(directory,`play-showreel-${process.pid}-${Date.now()}.mp4`)
const fps = 60
const shots = [
  {mode:'walk',seconds:9.6,sample:3.6},
  {mode:'bubbles',seconds:8.5,sample:5.45},
  {mode:'pass',seconds:8,sample:2.45},
]

async function prepare(browser) {
  const page = await browser.newPage()
  // No app shell, player save or wall-clock animation loop in the recorder.
  await page.route('**/*',route=>{
    const url = route.request().url()
    if(url===stage) return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Studio</title>'})
    return new URL(url).origin===origin ? route.continue() : route.abort()
  })
  await page.goto(stage)
  await page.evaluate(async fps=>{
    const {Scene,width,height} = await import('./scene.ts')
    const surface = document.createElement('canvas')
    surface.width = 1440
    surface.height = 800
    const ctx = surface.getContext('2d',{alpha:false,willReadFrequently:true})
    ctx.scale(surface.width/width,surface.height/height)
    // Rasterise the vector scenery once at twice its design size. Keep the
    // windmill separate so its rotation and the camera remain live.
    async function texture(file,w,h) {
      const image = new Image()
      image.src = file
      await image.decode()
      const cache = document.createElement('canvas')
      cache.width = w
      cache.height = h
      cache.getContext('2d').drawImage(image,0,0,w,h)
      return cache
    }
    const [bg,wheel] = await Promise.all([texture('meadow.svg',1800,1000),texture('wheel.svg',176,176)])
    let scene
    function advance(ticks) {
      for(let i=0;i<ticks;i++) scene.tick(1/120)
    }
    window.startShot = ({mode,offset})=>{
      scene = new Scene(mode)
      advance(Math.round(offset*120))
    }
    window.captureFrame = ()=>{
      advance(120/fps)
      scene.draw(ctx,bg,wheel)
      return surface.toDataURL('image/png').split(',')[1]
    }
  },fps)
  return page
}

async function* frames(page) {
  for(const {mode,seconds,sample} of shots) {
    const count = check ? 12 : Math.round(seconds*fps)
    console.log(`${mode}: ${count} frames`)
    await page.evaluate(options=>window.startShot(options),{mode,offset:check?sample:0})
    for(let i=0;i<count;i++) {
      yield Buffer.from(await page.evaluate(()=>window.captureFrame()),'base64')
    }
  }
}

async function render() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,
    args:['--disable-background-networking']})
  try {
    const page = await prepare(browser)
    mkdirSync(directory,{recursive:true})
    const encoder = spawn(ffmpeg,[
      '-hide_banner','-loglevel','error','-nostdin','-n',
      '-f','image2pipe','-framerate',String(fps),'-c:v','png','-i','pipe:0','-an',
      '-vf','scale=out_color_matrix=bt709:out_range=tv','-pix_fmt','yuv420p',
      '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
      '-c:v','libx264','-threads','6','-crf','15','-preset','fast','-g',String(fps*2),
      '-movflags','+faststart',temp,
    ],{stdio:['pipe','ignore','inherit'],windowsHide:true})
    const exited = once(encoder,'close')
    try {
      const [[code]] = await Promise.all([exited,pipeline(frames(page),encoder.stdin)])
      if(code!==0) throw new Error('FFmpeg exited with status '+code)
    } catch(error) {
      encoder.kill()
      await exited.catch(()=>{})
      throw error
    }
    execFileSync(ffmpeg,['-v','error','-xerror','-i',temp,'-f','null','-'],{windowsHide:true})
    if(check) console.log('PASS: decoded all three 12-frame samples.')
    else {
      renameSync(temp,output)
      console.log(output)
    }
  } finally {
    await browser.close()
    rmSync(temp,{force:true})
  }
}
render().catch(error=>{console.error(error);process.exitCode=1})
