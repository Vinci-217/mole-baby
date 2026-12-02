# 原版拉姆互动家具核对清单

截至 2026-12-02，已取得的小屋和家园客户端素材中，确认 **8 件原小屋家具让自家拉姆上场，1 件家具让自家拉姆说话**。另确认 **2 件宠物店固定设施**，小屋预览将它们做成了可摆放的家具。表内 11 件都可以在「布置小屋 → 拉姆互动」找到。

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
