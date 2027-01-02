# 拉姆小屋 · 跟随项目实现的交互预览

在项目根目录运行 `node docs/previews/room-live/serve.mjs`。需要先安装锁文件中的项目依赖。服务仅监听本机 127.0.0.1 的 11997 端口。关闭服务可在启动终端按 Ctrl+C。

[用品商店](http://127.0.0.1:11997/?page=shop) · [背包](http://127.0.0.1:11997/?page=bag) · [状态](http://127.0.0.1:11997/?page=status) · [小屋](http://127.0.0.1:11997/?page=home)

预览从项目的 App 进入小屋，打开面板时走 RoomDock 的原有入口。商店、背包、状态页使用 ShopBook、CarePocket 和 RoomPetPanel。商品与价格从 src/catalog.ts 读取，结算和照料沿用 src/game.ts。V9 设计快照单独保留在相邻的 room-status-v9 目录。两份预览均供评审，最终视觉方案仍待确认。

演示拉姆从中级开始，初始背包预置了物品。预览在当前页面的内存中使用独立存档，刷新或另开链接会从头开始。在同一页面点顶部图标切换才能连续体验。可用 [开心](http://127.0.0.1:11997/?page=status&mood=happy)、[低落](http://127.0.0.1:11997/?page=status&mood=low) 或 [困倦](http://127.0.0.1:11997/?page=status&mood=tired) 查看不同初始状态。

## Windows 桌面游戏试玩

Windows 桌宠的「一起玩耍 → 活动」每行四个，最后一排从左到右依次是「学院」「点点走」「抓泡泡」「和蝴蝶玩」。点点走接受左键指定目的地。抓泡泡一轮 30 秒，普通泡泡 1 分，金色 3 分，1.25 秒内再次点中算连击。按 Esc 或切换到其他应用会结束游戏。和蝴蝶玩是独立的短动画，自动挥两次网、停落、飞走。动画不显示游戏栏，不抢焦点，鼠标可穿透，失焦后也会继续播放。书本按钮在不启用计时时仍可播放一段读书动作。

在项目目录用 `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173 --strictPort` 启动开发服务，另一终端运行 `node scripts/preview-desktop-games.cjs --open` 打开已学语言课的独立测试档。换用 `--check` 可在真实 Electron 透明窗口检查玩法、模型、位置和读书。加 `--round` 会跑完两轮，检查中断、回忆和聊天 API 收到的两局成绩。单用 `--chat` 可验证未配置、配置成功、错误返回和昵称记忆，`--untimed` 可测关掉计时的读书动作，`--film` 可在 `artifacts/desktop-games/` 保留客户端顶泡泡和挥网的局部透明帧。截图只含应用窗口。

运行 `node scripts/preview-desktop-games.cjs --open --form senior --petting after` 可直接摸摸高级拉姆。待机和摸头都按 24 帧/秒播放 `lamubone.swf` 中 Sprite 1777 的正面飞行循环。仓库 `public/assets/original/flight/runtime.json` 记录了 11 个时间帧，其中第 9 帧是控制帧，沿用第 8 帧画面。身体和叶冠一起播放，摸头时的小手和爱心是项目已有的交互提示。运行 `node scripts/preview-desktop-games.cjs --check --form senior --petting after --film` 可核对两种状态的原图像素并录制 `artifacts/desktop-games/senior-original-frames.gif`。

角色沿用现有 DesktopCompanion 内的 Ram、RamVisual 和穿衣播放器。走路沿用 room-walk 和各形态的方向动作。初级和中级的眼睛、躯干来自项目 `grounded/source.json` 记录的分层资源，叶子曲线沿用 `src/leaf-gesture.ts`。高级和超级使用 `flight/runtime.json` 对应的朝向和飞行帧。游戏里的蓄力、变形、叶尖反弹、挥网、蝴蝶飞行与停落、泡泡挤压和粒子由项目新编排，使用 Canvas 2D 绘制。穿衣时保留既有穿衣播放器、走位和接触效果，不把裸身的分层变形套在衣服上。

## 历史草地概念稿

[点点走](http://127.0.0.1:11997/docs/previews/room-live/play-ideas.html#walk) · [接泡泡](http://127.0.0.1:11997/docs/previews/room-live/play-ideas.html#bubbles) · [默契传球](http://127.0.0.1:11997/docs/previews/room-live/play-ideas.html#pass) · [上轮概念图](http://127.0.0.1:11997/docs/previews/room-live/play/concepts.html)

以下内容仅描述上一版独立概念演示，桌面游戏已与它分开。

### 动作来源与实现

- 角色依据用户提供的日记封面双叶、眼睛和内页「悄悄告诉你」粉色造型重新设计，页头直接使用封面心情切片。对应原图及摘要见 [日记切片记录](../../../research/ram-diary-slices.md)。本轮采用 Canvas 2D 分层矢量绑定，自行编排动作与表情，未使用 Live2D SDK 或导出官方整段动画。背景、蝴蝶、足球及粒子均为本预览新制。
- play/scene.ts 用统一的 120 Hz 固定时间步协调位置、蓄力、离地、注视、接触和回弹。复用项目已有的 roomWalkTarget、stepRoomWalk、easeGaze、gesturePulse 与播放可见性模块。play/actor.ts 分别驱动叶片、头冠、眼睑、瞳孔、嘴、躯体和影子。play/football.ts 把截角二十面体投影到球面，每帧旋转并按可见半球裁切。play/effects.ts 管理气泡、星星和落地点反馈。
- 演示页只在本地预览入口提供。正式客户端没有挂载新入口。分辨率与时间步独立，可用同一场景录制或做交互回归。
- 启动服务后运行 `node docs/previews/room-live/check-play.cjs` 验证自动与手动、快速改目标、接金星、传球、漏接、暂停及入口隔离。另运行 `node node_modules/typescript/bin/tsc -p docs/previews/room-live/play` 检查预览专用 TypeScript。
- 运行 `node docs/previews/room-live/render-play.cjs` 用本机 FFmpeg 生成无界面、无声的 1440 × 800、60 fps 连播视频到 `artifacts/room-live/play-showreel.mp4`。加 `--check` 可先验证每段的编码和解码。

## 本轮预览

[睡觉](http://127.0.0.1:11997/?page=wardrobe&action=sleep) · [成长](http://127.0.0.1:11997/?page=growth) · [变化记录示例](http://127.0.0.1:11997/?page=status&history=1) · [语言课前](http://127.0.0.1:11997/?page=chat) · [语言课后](http://127.0.0.1:11997/?page=chat&speaking=1)

睡觉播放本地原客户端 resource/lahmClassRoom/lahmMovie/pet{2,3,4,101}Movie/0.swf。初、中、高、经典超拉分别使用各自的时间轴。种子借用初级，后期神力和三系借用经典超拉。原片不含试戴的衣服。适配仅用于形态选择、染色、尺寸和定位，醒来动作沿用项目原有实现。看书计时循环播放同目录 14.swf 的导出帧，书本图标沿用学院素材。

## 购物与照料复核

1. 单买一份可可果，余额从 1000 变为 975，背包新增一份。
2. 打开批量购买，选一份跳跳布丁，再翻到玩具选择一份魔法弹簧。两份共 150 豆，确认后还剩 825 豆。运动足球已拥有，不能重复购买。
3. 点顶部背包，单击跳跳布丁。拉姆回到小屋进食。在状态页打开变化记录，可查到本次饱食、水分和心情的变化。实际显示还会受自然消耗和数值上限影响。
4. 刷新恢复演示初始值。

## 日记和记忆

[拉姆自己写的日记](http://127.0.0.1:11997/?page=diary&view=story) · [记忆小本子](http://127.0.0.1:11997/?page=chat&harness=1) · [聊天连接与日记设置](http://127.0.0.1:11997/?page=settings&section=chat)

示例档案里的小满喜欢向日葵，刚学会骑车，拉姆刚学完涂鸦课。示例档案预置几条小本子笔记，再走正常的日记结算。运行 `node docs/previews/room-live/check-harness.cjs` 可用本机模拟响应验证聊天到日记的完整路径，不需要 API Key。

## 版本说明与更新检测

[查看安装版本](http://127.0.0.1:11997/?page=notes) · [模拟检查更新](http://127.0.0.1:11997/?page=update) · [商店食物第二页](http://127.0.0.1:11997/?page=shop&sheet=2)

小屋左上角拉姆图标可随时打开本版本说明。预览采用项目现有版本，不会把尚未确认的界面变化写进旧版历史。模拟检查使用本地内存，按钮不会下载、安装或发布任何文件。修改版本或文案后重启预览服务，以加载新说明。

游戏和学院只保留标题、图标、操作及正在进行的活动。成长页先选形态，面板下方点“确认切换”才生效。商店的三件缺图商品保留名称和价格，来源核对见 [用品记录](../../../research/items-states.md)。
