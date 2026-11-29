package com.molebaby.ramu;

import android.content.*;
import android.content.pm.PackageManager;
import android.os.*;
import android.webkit.WebView;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.uiautomator.*;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import java.io.*;
import java.util.concurrent.*;
import java.util.function.BooleanSupplier;
import static org.junit.Assert.*;

/** Real WebView + Activity/overlay lifecycle, not a second simulation of the pet. */
@RunWith(AndroidJUnit4.class)
public final class AndroidSmokeTest {
    static final long TIMEOUT=240000;
    static final android.app.Instrumentation instrumentation=InstrumentationRegistry.getInstrumentation();
    static Context context(){return instrumentation.getTargetContext();}
    static RamuHost host(){return ((RamuApplication)context().getApplicationContext()).host();}
    static void ui(Runnable run){instrumentation.runOnMainSync(run);}
    static void waitFor(BooleanSupplier ready)throws Exception{waitFor(ready,30000,"Timed out waiting for Android state");}
    static void waitFor(BooleanSupplier ready,long timeout,String expected)throws Exception{long until=SystemClock.elapsedRealtime()+timeout;while(!ready.getAsBoolean()){if(SystemClock.elapsedRealtime()>until)throw new AssertionError(expected);SystemClock.sleep(100);}}
    static String js(String expression)throws Exception{CountDownLatch latch=new CountDownLatch(1);String[] value={null};ui(()->host().web.evaluateJavascript(expression,result->{value[0]=result;latch.countDown();}));assertTrue("JS callback",latch.await(20,TimeUnit.SECONDS));return value[0];}
    static boolean has(String selector){try{return "true".equals(js("Boolean(document.querySelector("+JSONObject.quote(selector)+"))"));}catch(Exception e){return false;}}
    static void tap(String expression)throws Exception{gesture(expression,false);}
    static void hold(String expression)throws Exception{gesture(expression,true);}
    static void gesture(String expression,boolean longPress)throws Exception{
        String script="(()=>{const e="+expression+";if(!e||e.disabled)return null;e.scrollIntoView({block:'nearest',inline:'nearest'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);if(!r.width||!r.height||!hit||!(e===hit||e.contains(hit)))return null;return {x,y,viewport:innerWidth,height:innerHeight};})()";
        String[] result={null};waitFor(()->{try{result[0]=js(script);return result[0]!=null&&!result[0].equals("null");}catch(Exception e){return false;}},30000,"Button must be usable by a real finger: "+expression);
        // DOM readiness does not guarantee that WebView has committed its
        // scroll/layout to the input compositor. Send one tap only, after the
        // real visual-state callback, then require a trusted click event.
        drawn();
        String[] previous={null};int[] stable={0};
        waitFor(()->{try{String next=js(script);if(next==null||next.equals("null"))return false;JSONObject geometry=new JSONObject(next);int[] size=new int[2];ui(()->{size[0]=host().web.getWidth();size[1]=host().web.getHeight();});double scale=size[0]/geometry.getDouble("viewport");boolean synchronizedSize=Math.abs(size[1]/scale-geometry.getDouble("height"))<2;stable[0]=synchronizedSize&&next.equals(previous[0])?stable[0]+1:0;previous[0]=next;return stable[0]>=3;}catch(Exception error){return false;}},10000,"Native and DOM geometry must settle before the physical gesture: "+expression);
        result[0]=js(script);assertNotEquals("The painted button must remain usable", "null",result[0]);
        JSONObject point=new JSONObject(result[0]);int[] location=new int[2],width=new int[1];ui(()->{host().web.getLocationOnScreen(location);width[0]=host().web.getWidth();});double scale=width[0]/point.getDouble("viewport");
        js("window.__moleTestTarget="+expression+";window.__moleTestInput?.abort();window.__moleTestInput=new AbortController();window.__moleTestPointer={};for(const type of ['pointerdown','pointerup','pointercancel','click'])document.addEventListener(type,e=>window.__moleTestPointer[type]={x:e.clientX,y:e.clientY,trusted:e.isTrusted,matched:window.__moleTestTarget===e.target||window.__moleTestTarget?.contains(e.target),target:e.target.closest('button,input')?.outerHTML?.slice(0,300)},{once:true,capture:true,signal:window.__moleTestInput.signal})");
        int x=location[0]+(int)Math.round(point.getDouble("x")*scale),y=location[1]+(int)Math.round(point.getDouble("y")*scale);
        UiDevice device=UiDevice.getInstance(instrumentation);
        assertTrue(longPress?device.swipe(x,y,x,y,180):device.click(x,y));SystemClock.sleep(180);
        String event=longPress?"pointerdown":"click";
        waitFor(()->{try{return "true".equals(js("window.__moleTestPointer?."+event+"?.trusted===true&&window.__moleTestPointer?."+event+"?.matched===true"));}catch(Exception e){return false;}},5000,"Physical gesture must dispatch a trusted "+event+": "+expression);
    }
    static void click(String selector)throws Exception{tap("document.querySelector("+JSONObject.quote(selector)+")");}
    static void textButton(String text)throws Exception{tap("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==="+JSONObject.quote(text)+")");}
    static void drawn()throws Exception{CountDownLatch latch=new CountDownLatch(1);ui(()->{host().web.postVisualStateCallback(SystemClock.uptimeMillis(),new WebView.VisualStateCallback(){@Override public void onComplete(long requestId){latch.countDown();}});host().web.postInvalidateOnAnimation();});assertTrue("The real WebView compositor must present its current page",latch.await(20,TimeUnit.SECONDS));SystemClock.sleep(600);}
    static void dismissKeyboard()throws Exception{
        ui(()->context().getSystemService(android.view.inputmethod.InputMethodManager.class).hideSoftInputFromWindow(host().web.getWindowToken(),0));
        if(Build.VERSION.SDK_INT>=30)waitFor(()->{
            boolean[] hidden={false};ui(()->{android.view.WindowInsets insets=host().web.getRootWindowInsets();hidden[0]=insets!=null&&!insets.isVisible(android.view.WindowInsets.Type.ime());});return hidden[0];
        },10000,"The native keyboard must close before locating the adoption button");
        // Closing the IME resizes the Activity and recentres the form. Commit
        // that layout before deriving physical finger coordinates from the DOM.
        instrumentation.waitForIdleSync();drawn();
    }
    static void shell(String command)throws Exception{try(ParcelFileDescriptor fd=instrumentation.getUiAutomation().executeShellCommand(command);InputStream in=new ParcelFileDescriptor.AutoCloseInputStream(fd)){while(in.read()!=-1){}}}
    static void rotateDisplay(UiDevice device,boolean landscape)throws Exception{
        context().startActivity(new Intent().setClassName(instrumentation.getContext().getPackageName(),RotationFixtureActivity.class.getName())
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("landscape",landscape));
        waitFor(()->(device.getDisplayWidth()>device.getDisplayHeight())==landscape,15000,"The foreground test app must actually rotate the physical display");
    }
    @Test public void readsTheVerifiedSignersOfAnApkArchive() throws Exception {
        Context app = context();
        PackageManager pm = app.getPackageManager();
        var archive = AndroidUpdates.readSignedArchive(pm, new File(app.getApplicationInfo().sourceDir));
        assertNotNull(archive);
        assertEquals(app.getPackageName(), archive.packageName);
        int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        assertEquals(AndroidUpdates.signers(pm.getPackageInfo(app.getPackageName(), flags)), AndroidUpdates.signers(archive));
    }
    @Test public void adoptionCareOverlayAndRecoveryKeepOnePet()throws Exception{
        shell("appops set "+context().getPackageName()+" SYSTEM_ALERT_WINDOW allow");
        if(Build.VERSION.SDK_INT>=33)shell("pm grant "+context().getPackageName()+" android.permission.POST_NOTIFICATIONS");
        instrumentation.startActivitySync(new Intent(context(),RamuActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        try{
            waitFor(()->host().loaded&&has("[aria-label='选择蓝色拉姆']"),TIMEOUT,"First offline asset preparation and page load");assertFalse(host().controller.petMode);assertFalse(host().controller.attached);
            click("[aria-label='选择蓝色拉姆']");textButton("给它起名");waitFor(()->has("#pet-name"));
            js("(()=>{const input=document.querySelector('#pet-name');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'安卓小蓝');input.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:'安卓小蓝'}));input.dispatchEvent(new Event('change',{bubbles:true}));input.blur();})()");dismissKeyboard();textButton("带拉姆回家！");waitFor(()->has(".room-dock"));
            assertFalse("Adoption opens the house without starting an overlay",host().controller.petMode);
            waitFor(()->host().store.pet().optString("name").equals("安卓小蓝"));long petId=host().store.pet().getLong("createdAt");WebView runtime=host().web;
            waitFor(()->{try{return "true".equals(js("Array.from(document.images).filter(im=>im.getBoundingClientRect().width>0&&im.getBoundingClientRect().height>0).every(im=>im.complete&&im.naturalWidth>0)"));}catch(Exception e){return false;}},30000,"All visible original artwork must load from the active private resource pack");
            click(".room-dock [aria-label='打开背包']");waitFor(()->has(".pocket-items"));assertEquals("true",js("document.documentElement.scrollWidth<=innerWidth"));
            click("[aria-label='关闭面板']");click(".room-dock [aria-label='陪伴设置']");waitFor(()->has("[aria-label='安卓陪伴设置']"));assertEquals("true",js("document.documentElement.scrollWidth<=innerWidth"));
            click("[aria-label='关闭面板']");assertFalse("A fresh room has no music box",host().musicPlaying);
            click(".room-side-tools [aria-label='布置小屋']");
            click("[data-furniture-item='music-box'] [aria-label='购买']");
            click("[data-furniture-item='music-box'] [aria-label='放进小屋']");
            click(".room-side-tools [aria-label='完成布置']");
            String musicBox=".room-placed-item[data-furniture='music-box']";
            click(musicBox);
            try{waitFor(()->host().musicPlaying,30000,"The placed music box should play in the house");}catch(AssertionError error){throw new AssertionError("Audio diagnostic: "+js("(()=>{const a=document.querySelector('audio[data-ramu-bgm]');return {audio:!!a,ready:a?.readyState,network:a?.networkState,paused:a?.paused,error:a?.error?.code,visible:document.visibilityState,prefs:localStorage.getItem('ramu-room-media-v1')}})()"));}SystemClock.sleep(1000);assertTrue("Native audio focus must not pause our own WebView",host().musicPlaying);
            click("[aria-label='允许后台播放音乐']");waitFor(()->host().backgroundMusic&&host().service!=null,10000,"Enabling background music should start its foreground service");UiDevice device=UiDevice.getInstance(instrumentation);device.pressHome();SystemClock.sleep(1200);assertTrue("Opted-in music should continue when the house is backgrounded",host().musicPlaying);
            device.openNotification();UiObject musicHome=device.findObject(new UiSelector().text("安卓小蓝在陪着你"));assertTrue(musicHome.waitForExists(10000));musicHome.click();waitFor(()->host().activityVisible&&has(".room-dock"));
            if(!has("[aria-label='允许后台播放音乐']"))click(musicBox);
            click("[aria-label='允许后台播放音乐']");waitFor(()->!host().backgroundMusic);
            // A saved position from a larger display can already be outside
            // the current screen before the first overlay is attached.
            ui(()->{host().controller.x=80;host().controller.y=host().controller.area().y;});
            click("[aria-label='关闭面板']");textButton("悬浮陪伴");waitFor(()->host().controller.attached&&host().controller.petMode);assertSame(runtime,host().web);assertEquals(petId,host().store.pet().getLong("createdAt"));
            assertTrue("First attach must fit an old out-of-screen position",host().controller.y>=0&&host().controller.y+host().controller.height<=host().controller.area().y+1);
            waitFor(()->has("[data-testid='desktop-character']"));
            int[] location=new int[2];ui(()->host().controller.position(60,120));SystemClock.sleep(250);ui(()->host().web.getLocationOnScreen(location));float beforeDrag=host().controller.x;
            device.swipe(location[0]+host().controller.px(80),location[1]+host().controller.px(125),location[0]+host().controller.px(150),location[1]+host().controller.px(140),18);
            waitFor(()->host().controller.x>beforeDrag+10,10000,"A real finger drag should move the seed pet window");
            SystemClock.sleep(1000);
            js("window.__moleLongPressMenus=0;document.addEventListener('contextmenu',()=>window.__moleLongPressMenus++,{capture:true})");
            hold("document.querySelector('[data-testid=desktop-character]')");
            assertFalse("A real Android long press must not open the desktop right-click backpack",host().controller.panel);
            assertFalse("The renderer must stay out of a companion panel after a long press",has("[data-testid=companion-panel]"));
            System.out.println("PASS trusted Android long press without backpack; contextmenu events="+js("window.__moleLongPressMenus"));
            drawn();device.takeScreenshot(new File(context().getExternalFilesDir(null),"android-floating.png"));
            // The house Activity may be destroyed while its retained pet lives
            // in the service. Rotation must still keep the overlay on screen.
            waitFor(()->host().service!=null);ui(()->host().activity.finish());waitFor(()->host().activity==null);assertTrue(host().controller.attached);
            // Run another real app: AOSP Launcher's portrait lock prevents a
            // UiDevice rotation request from exercising the service at all.
            ui(()->host().controller.position(80,host().controller.area().y-180));rotateDisplay(device,true);
            waitFor(()->host().controller.area().x>host().controller.area().y&&host().controller.y>=0&&host().controller.y+host().controller.height<=host().controller.area().y+1,10000,"The complete visible pet viewport must fit after rotation even without an Activity");
            assertNull("Rotation must not recreate the house Activity",host().activity);assertSame(runtime,host().web);assertTrue(host().controller.attached);
            drawn();device.takeScreenshot(new File(context().getExternalFilesDir(null),"android-floating-landscape.png"));
            rotateDisplay(device,false);waitFor(()->host().controller.area().y>host().controller.area().x);device.pressHome();
            // Seed pets can be dragged and docked, even though they cannot wander.
            ui(()->{host().controller.interacting=false;host().controller.position(-30,200);host().controller.dock();});waitFor(()->"hidden".equals(host().controller.edgePose));assertEquals("left",host().controller.edgeSide);
            rotateDisplay(device,true);waitFor(()->host().controller.area().x>host().controller.area().y);
            assertEquals("left",host().controller.edgeSide);assertEquals("hidden",host().controller.edgePose);assertEquals(-30f,host().controller.x,.01f);
            rotateDisplay(device,false);waitFor(()->host().controller.area().y>host().controller.area().x);device.pressHome();
            ui(()->host().controller.peek(true));assertEquals("left",host().controller.edgeSide);assertEquals("peek",host().controller.edgePose);
            ui(()->{host().controller.downX=0;host().controller.downY=200;host().controller.startDrag(Json.of("x",-30,"y",0));host().controller.rawX=150;host().controller.rawY=230;host().controller.drag();host().controller.endDrag();});assertNull(host().controller.edgeSide);assertTrue(host().controller.x>0);
            ui(()->host().controller.through(true));assertTrue(host().controller.mouseThrough);
            device.openNotification();UiObject recover=device.findObject(new UiSelector().text("恢复触摸"));assertTrue("Notification must expose recovery",recover.waitForExists(10000));recover.click();waitFor(()->!host().controller.mouseThrough);
            // A notification can interrupt an expanded original spell window.
            // Returning home must restore the body anchor and clear its offset.
            float anchorX=host().controller.x,anchorY=host().controller.y;
            ui(()->host().controller.effect(Json.of("x",-80,"y",-50,"width",400,"height",330)));
            assertTrue(host().controller.effectExpanded);
            device.openNotification();UiObject home=device.findObject(new UiSelector().text("安卓小蓝在陪着你"));assertTrue("Notification body opens the house",home.waitForExists(10000));home.click();waitFor(()->host().activityVisible&&!host().controller.petMode&&has(".room-dock"));assertSame(runtime,host().web);assertEquals(petId,host().store.pet().getLong("createdAt"));
            assertFalse("Home must discard the interrupted effect frame",host().controller.effectExpanded);
            assertEquals(0,host().controller.effectX);assertEquals(0,host().controller.effectY);
            assertEquals(anchorX,host().controller.x,.01f);assertEquals(anchorY,host().controller.y,.01f);
            textButton("悬浮陪伴");waitFor(()->host().controller.attached&&host().controller.petMode);
            assertEquals(160,host().controller.width);assertEquals(240,host().controller.height);
            ui(()->host().controller.panel(true));waitFor(()->host().controller.panel);
            float panelAnchorX=host().controller.x+host().controller.panelPetX,panelAnchorY=host().controller.y+host().controller.panelPetY;
            device.openNotification();home=device.findObject(new UiSelector().text("安卓小蓝在陪着你"));assertTrue(home.waitForExists(10000));home.click();waitFor(()->host().activityVisible&&!host().controller.petMode&&has(".room-dock"));
            assertFalse(host().controller.panel);assertEquals(160,host().controller.width);assertEquals(240,host().controller.height);
            assertEquals(panelAnchorX,host().controller.x,.01f);assertEquals(panelAnchorY,host().controller.y,.01f);assertSame(runtime,host().web);
            // Exercise the actual bundled SWF engine inside the native WebView,
            // without changing the adopted pet or its upgrade fixture.
            js("(()=>{window.__originalSmoke={};window.__originalSmokeListener=e=>{if(e.data?.token!=='android-swf')return;const type=e.data.type;if(type==='ram-original-ready')window.__originalSmoke.ready=true;if(type==='ram-original-error')window.__originalSmoke.error=e.data.value;if(type==='ram-original-mask')window.__originalSmoke.pixels=e.data.value.filter(a=>a>32).length;};addEventListener('message',window.__originalSmokeListener);const frame=document.createElement('iframe');frame.id='android-original-smoke';frame.style.cssText='position:fixed;left:0;top:0;width:180px;height:194px;z-index:9999';frame.src='./assets/original/official/runtime.html?id=7d44ff45c11e567f&form=level2&loop=1&registerBody=1&token=android-swf';document.body.append(frame);})()");
            waitFor(()->{try{return "true".equals(js("Boolean(window.__originalSmoke?.error||(window.__originalSmoke?.ready&&window.__originalSmoke?.pixels>0))"));}catch(Exception error){return false;}},60000,"Bundled original outfit must load and paint in the native Android WebView");
            assertEquals("Native source player error: "+js("window.__originalSmoke"),"true",js("!window.__originalSmoke.error&&window.__originalSmoke.ready&&window.__originalSmoke.pixels>0"));
            js("document.getElementById('android-original-smoke').remove();removeEventListener('message',window.__originalSmokeListener);delete window.__originalSmokeListener");
            context().getSharedPreferences("upgrade-fixture",0).edit().putLong("petId",petId).putInt("code",context().getPackageManager().getPackageInfo(context().getPackageName(),0).versionCode).commit();host().store.flush();
            drawn();File picture=new File(context().getExternalFilesDir(null),"android-house.png");device.takeScreenshot(picture);
            RamuActivity previous=host().activity;ui(previous::recreate);waitFor(()->host().activity!=null&&host().activity!=previous&&host().activityVisible&&has(".room-dock"));assertEquals(petId,host().store.pet().getLong("createdAt"));assertSame(runtime,host().web);
            drawn();
        }finally{
            try{UiDevice.getInstance(instrumentation).takeScreenshot(new File(context().getExternalFilesDir(null),"android-last-screen.png"));if(host().web!=null){JSONObject diagnostic=Json.parse(js("({text:document.body.innerText.slice(0,5000),pointer:window.__moleTestPointer,visible:document.visibilityState,viewport:[innerWidth,innerHeight],audio:(()=>{const a=document.querySelector('audio[data-ramu-bgm]');return a?{ready:a.readyState,paused:a.paused,error:a.error?.code}:null})()})"));diagnostic.put("native",host().controller.state());diagnostic.put("display",Json.of("width",host().controller.area().x,"height",host().controller.area().y,"petX",host().controller.x,"petY",host().controller.y));SafeFiles.writeText(new File(context().getExternalFilesDir(null),"android-ui-state.txt"),diagnostic.toString());}}catch(Exception ignored){}
            try{rotateDisplay(UiDevice.getInstance(instrumentation),false);UiDevice.getInstance(instrumentation).pressHome();}catch(Exception ignored){}
            ui(()->{if(host().activity!=null)host().activity.finish();});
        }
    }
}
