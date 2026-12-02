# 原版拉姆互动家具核对清单

截至 2026-12-02，已取得的小屋和家园客户端素材中，确认 **8 件原小屋家具让自家拉姆上场，1 件家具让自家拉姆说话**。小屋另接入 **2 件原宠物店设施**，共 11 件可以在「布置小屋 → 拉姆互动」找到。

| 原版位置 | 名称 | 原版编号 | 自家拉姆的反应 |
| --- | --- | --- | --- |
| 小屋 | 拉姆跳舞机 | `160202` | 跳舞，66 帧 |
| 小屋 | 拉姆跑步机 | `160203` | 跑步，12 帧 |
| 小屋 | 拉姆小秋千 | `160206` | 荡秋千，38 帧 |
| 小屋 | 弹跳小床 | `160208` | 在小床上弹跳，10 帧 |
| 小屋 | 拉姆小窝 | `160229` | 待在小窝里，44 帧 |
| 小屋 | 拉姆城堡小窝 | `160773` | 待在城堡小窝里，44 帧 |
| 小屋 | 南瓜猫车拉姆窝 | `160840` | 待在南瓜猫车里，44 帧 |
| 小屋 | 花骨朵拉姆小床 | `160889` | 待在花骨朵小床上，44 帧 |
| 小屋 | 拉姆魔法镜 | `160424` | 在原地说话 |
| 宠物店地图 21 | 拉姆滑滑梯 | `lahm1` | 滑滑梯，216 帧 |
| 宠物店地图 21 | 拉姆滚轮 | `playlahmMC.lahm2` | 跑滚轮，188 帧 |

八件小屋家具的点击入口都是 `newEditHouseView.changeStatus`。它读取原件的 `mc2.needPet`，切换到第二状态，再按自家拉姆的颜色给 `pet.petBody` 着色。魔法镜由 `GoodsLogic` 调用随行拉姆的 `lamu_say`。本项目保留这次对白互动，预览中的台词按小屋角色的口吻改写。[客户端主模块](https://mole.61.com/dll/ClientAppDLL.swf) · [原物品配置](https://mole.61.com/dll/ClientConfigDLL.swf)

宠物店的 `PlayShopPet` 启动原文件内的身体、帽子与设施时间轴。表中帧数按应用取帧范围计，10 段动画均为 24 fps。小屋中的尺寸、摆放角度和点击范围是项目适配。地图 141 带有同一组滑梯和滚轮角色轨迹，轮子的身体轨迹相同，滑梯仅有两个关键帧的倾斜参数精度不同。该文件缺少地图 21 供 `PlayShopPet` 使用的两枚点击入口，归为同组原片的另一版本。[地图 21 原文件](https://mole.61.com/resource/map/21.swf) · [地图 141 存档原件](https://github.com/Miigon/RecMoleRes/blob/7a6d6b3c7037a85afb28ad6abd4d7f4adfddb5ff/root/resource/map/141.swf)

## 家园原片

拉姆野餐组合 `1220317` 由 `HomeSpecialGoods` 交给 `BasicGood`，点击切换到第二状态，播放家具内的两位角色及道具。家具内的脚本只在首帧停止两个时间轴，点击入口没有绑定随行拉姆或它的配色。预览将这件归到「家具动效」，保留 142 帧原画面，自家拉姆会留在原地。[拉姆野餐组合原件](https://github.com/Miigon/RecMoleRes/blob/7a6d6b3c7037a85afb28ad6abd4d7f4adfddb5ff/root/resource/home/item/swf/1220317.swf)

家园中的拉姆跷跷板 `1220079`、拉姆摩天轮 `1220143` 和爆米花弹簧床 `1220400` 同样归到「家具动效」。金色秋千 `1220115` 和宫廷私家跳水台 `1220116` 的上场角色是玩家的摩尔。已核对的家园家具中，没有找到能让自家拉姆上场的原始点击入口。[固定版本家具存档](https://github.com/Miigon/RecMoleRes/tree/7a6d6b3c7037a85afb28ad6abd4d7f4adfddb5ff/root/resource/home/item/swf)

## 覆盖范围和待补原片

- 对 1,867 份小屋及家园家具 SWF 核对了脚本、实例名和时间轴，其中含 14 个台版补充原件或版本。对 149 件家园候选检查了点击状态，另导出复查了 74 份含相关脚本标记的家具。沿班级装饰的点击入口和找到的原件一并复查，未发现新的自家拉姆动作。[固定版源文件](https://github.com/Miigon/RecMoleRes/tree/7a6d6b3c7037a85afb28ad6abd4d7f4adfddb5ff/root/resource) · [台版客户端主模块](https://mole.61.com.tw/dll/ClientAppDLL.swf)
- 核对了固定存档的 359 个地图 SWF。除宠物店两版以外，另外六张地图的命中来自随文件打包的通用小屋、家园、班级和宠物类。`PlaylamuSportsPet` 仍记录运动场两项旧交互，已取得的地图 68 版本缺少对应的 `lahm1` 和 `petSkip.lahm2` 原动作。搜索到的更旧存档也未取到这两段原片，暂留线索。[固定版地图目录](https://github.com/Miigon/RecMoleRes/tree/7a6d6b3c7037a85afb28ad6abd4d7f4adfddb5ff/root/resource/map) · [台版运动场原文件](https://mole.61.com.tw/resource/map/68.swf)

可复核记录保存在 `local-assets/research/room-furniture-complete-2026-12-02/`。每件已接入动画的源文件哈希和导出帧数见 `public/assets/original/furniture-actions/sources.json`。清单覆盖目前取得的版本，缺档的老版本仍可能有其他家具或场景设施。

## 滚轮校正与早期版本补查

宠物店滚轮的轮圈轴心、蓝色横杆和两个木架在原图里各有不同的斜率。按两圈的 490×65 twip 轴距和位图 492 的轮圈中心线，对齐小屋中的横轴和竖轴。位图 494 的横杆以各自的中点校正，两块木架图层分别挪动半个高度差，让两个底脚落在同一水平线上。静止图、188 帧动作和配色遮罩共用同一套出图坐标。原前后轮杆层各有两个停留姿态。小屋预览沿原轮杆坐标补出六个连续位置，调整成前侧上行、后侧下行。拉姆身体、帽子和遮挡顺序继续用原时间轴。旧小屋滚轮 `160089` 保留为静态摆件。[原版宠物店地图](https://mole.61.com/resource/map/21.swf)

用两地区客户端的资源版本索引补查地图，尝试了 718 个地址，取得 480 份可解析文件。其中 360 份与固定存档对应原件不同，去重后为 353 份。角色入口再次指向地图 21 和 141 的宠物店滑梯、滚轮。另查了 25 份归档游戏模块和台版原客户端的拉姆对白入口，现有清单仍为 11 项。[固定版地图目录](https://github.com/Miigon/RecMoleRes/tree/7a6d6b3c7037a85afb28ad6abd4d7f4adfddb5ff/root/resource/map) · [固定版游戏模块](https://github.com/Miigon/RecMoleRes/tree/7a6d6b3c7037a85afb28ad6abd4d7f4adfddb5ff/root/module/game)

原页游玩家实测也区分了可在小屋触发的秋千、小床、跑步机，以及蓝色爬架、旧跑步机、小哑铃、小泳池等摆件。对照 2010 年新浪存档启动器、2013 年主页客户端及其版本加载规则，补查了旧运动场和学院的地址。运动场控制代码仍有两项入口，匹配的时间轴原片仍缺。新的查档回执及滚轮逐帧校验保存在 `local-assets/research/room-furniture-wheel-2026-12-02/`。[原页游玩家实测](https://www.dcard.tw/f/mole_world/p/254433962) · [2010 年启动器存档](https://workers.web.flash.homes/flash/BET2-WBAB-JG64) · [2013 年官网客户端存档](https://web.archive.org/web/20130217085758/http://mole.61.com/Client.swf)

本轮又复核了本地原件库和运动场宣传片。宣传片主时间轴有 1,426 帧，放置标签内未见 `lahm1`、`lahm2` 或 `petSkip` 实例。家园 `HomeEditView.gotoVisible` 检查 `needPet` 的分支只在恢复家具状态时回到第 1 帧，沿点击链仍未找到把随行拉姆绑定到家园家具的调用。保留这两条线索，等待能核对的旧版地图。

## 原版木浴盆

`lamubone.swf` 的 `wash` 带有木浴盆原图形 205 和拉姆、浴盆、泡沫分层。初级、中级、高级和经典超拉分别使用 Sprite 316、1112、1632、1906，对应 191、205、206、212 个可见帧，保持 24 fps。导出包括浴盆淡入、洗澡和浴盆淡出，小屋根据首帧的身体宽度和脚线登记坐标。道具归到「背包 → 清洁」，可重复使用，从旧预览档的家具所有权迁移一次。神力及三系的同款原片未确认，使用现有清洁动作回退。[原客户端角色 SWF](https://raw.githubusercontent.com/Miigon/RecMoleRes/7a6d6b3c7037a85afb28ad6abd4d7f4adfddb5ff/root/resource/NPC/lamubone.swf)

原小屋摆件「拉姆泡沫浴缸」`160371` 和「拉姆恒温浴缸」`160508` 仍播放各自的泡沫动效。检查了两件家具及相关温泉摆件的点击层，未找到让自家拉姆入浴的入口，也未确认独立的澡堂地图。[台版官方物品公告](https://www.61.com.tw/molemain/news/page/MzYjXyMyI18jMzYwNg__)
