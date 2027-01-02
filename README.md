<div align="center">
  <img src="public/icons/ramu.png" width="88" alt="拉姆" />
  <h1>拉姆 · mole-baby</h1>
  <p>把摩尔庄园的小拉姆，养在你的桌面上。</p>
  <p>
    <a href="https://github.com/Vinci-217/mole-baby/releases/latest">下载安装</a> ·
    <a href="docs/UPDATES.md">更新说明</a> ·
    <a href="docs/SAVE-DATA.md">存档与备份</a> ·
    <a href="https://github.com/Vinci-217/mole-baby/issues">反馈问题</a>
  </p>
</div>

## 下载

到 [Releases](https://github.com/Vinci-217/mole-baby/releases/latest) 选择与你设备匹配的安装包。

| 平台 | 安装包与使用方式 |
| --- | --- |
| Windows 10 / 11 · 64 位 | 下载 `Setup.exe` 安装；ZIP 需完整解压，再运行包内的「拉姆.exe」或「启动拉姆.cmd」。 |
| Windows 7 SP1 / 8 / 8.1 | 按系统位数选 `legacy-x64` 或 `legacy-ia32`。[兼容说明](docs/WINDOWS.md) |
| macOS 12+ | M 系列选 `arm64.dmg`，Intel 选 `x64.dmg`；打开后拖入「应用程序」。[Mac 指引](docs/MACOS.md) |
| Android 8+ / HarmonyOS 4.x | 优先安装固定签名 APK，支持覆盖升级；另提供 XAPK 分包版，需 XAPK 安装器。[手机安装与权限说明](docs/ANDROID.md) |

预览分支中的改动不代表已经发版。HarmonyOS NEXT 不运行 Android APK；桌面版关闭窗口后会留在托盘或 Mac 菜单栏，选择「退出拉姆」才会完全退出。

### v0.38.0 更新

在小屋翻开拉姆日记，写下自己的心情，也看看拉姆记住了哪些小事。桌面「一起玩耍」新增「点点走」「抓泡泡」和「和蝴蝶玩」。每局抓泡泡 30 秒，玩完可以和上一局比比成绩。

学完语言课并配置聊天 API 后即可对话。点击小屋左上角的拉姆图标，可查看本次更新的完整说明。[查看更新记录](RELEASE_NOTES.md)

## 可以做什么

- **桌面陪伴**：拖动、摸摸、拖动边角等比缩放、贴边躲藏，以及可开关的散步与专注提醒。
- **慢慢养大**：四种初始颜色，自动成长或手动固定形态；照料六项状态，从背包单击使用用品。
- **布置小屋**：切换背景与音乐，自由摆放、复制和缩放家具，用留言板记录待办；桌面足球菜单也能直接打开。
- **餐厅打工**：进入餐厅观看拉姆取餐、端盘送餐，客人进店、用餐、离开的完整动画循环，可自由切换 15 套原版背景。[餐厅动画与适配说明](docs/RESTAURANT.md)
- **一起玩耍**：原版道具动作、小游戏、课程和餐厅打工；游戏音效可独立关闭，经历保存在本机回忆里。
- **和拉姆聊天**，可以让它读书、使用背包用品、表演已学的魔术或魔法，也能约定吃饭、休息和学习提醒。拉姆会记住对话中的事情，普通回忆会逐渐淡去，也可以请它忘掉一件事。
- **认识摩尔庄园**，聊天会结合当前心情、物品、动作、书架和庄园背景资料。配置聊天 API 后可以开始对话，DeepSeek 的联网查询可在设置中开关。

![穿着粉兔帽的拉姆与小屋示例](docs/previews/room-dressed-example.png)

*小屋与装扮示例：穿上粉兔帽的拉姆。*

玩法数值见[摩尔豆数值](docs/摩尔豆数值.md)与[状态数值](docs/状态数值.md)。更多动作演示收在[动画画廊](docs/README-ARCHIVE.md)，素材出处与适配范围见 [ASSETS.md](ASSETS.md)。

## 存档与更新

拉姆、物品、成长、留言和回忆会自动保存在本机。小屋「设置 → 导出存档」可以备份；换设备时通过「导入存档」恢复。**覆盖更新沿用旧数据，请不要卸载、清除应用数据或删除用户目录。**

Windows / Mac 可在托盘或设置里检查更新，下载和安装分别确认；Android 支持更新检查、Wi-Fi 自动下载与系统安装确认。不同平台的存档位置和恢复方式见[存档说明](docs/SAVE-DATA.md)，升级方式见[更新说明](docs/UPDATES.md)。

## 开发

需要 Node.js 22 与 npm。

```sh
npm ci
npm run dev              # 浏览器预览
npm run desktop:dev      # Electron 桌面调试
npm run build            # 类型检查与生产构建
npm test                 # 养成、存档、窗口与更新测试
```

使用操作见[小屋布置与桌面计时](docs/ROOM-LAYOUT.md)。打包命令见 [package.json](package.json)。[Android 构建](docs/ANDROID.md) · [Mac 签名](docs/MACOS-SIGNING.md) · [课程说明](docs/COURSES.md)

发版统一使用 `npm run release -- --check` 检查；维护者确认本轮发布后，运行 `npm run release -- --push`。各平台打包、成品校验和发布由 GitHub Actions 完成，完整操作与存档保护要求见 [AGENTS.md](AGENTS.md#通用发版流程)。

提交问题时，请附上系统、软件版本、复现步骤，以及完整报错文字。涉及存档的问题请先导出备份。

## 开源协议

本项目原创代码与文字文档采用 [MIT License](LICENSE)，允许学习、修改、分发、商用和闭源衍生；复制或分发全部或实质性部分时须保留版权与许可声明。完整适用范围见 [LICENSING.md](LICENSING.md)。

**MIT 授权不覆盖《摩尔庄园》官方素材、其他媒体素材或第三方代码。** 第三方代码沿用各自许可；角色、图片、动画、音乐、图标等素材的来源与权益见 [ASSETS.md](ASSETS.md)，本项目的开源许可不代表获得这些素材的使用授权。

## Token 赞助鸣谢

感谢以下朋友对开发所需 Token 的支持。名单按**首次支持时间从早到晚**排列（从左到右、从上到下），同一位赞助者合并展示。

| | | |
| :---: | :---: | :---: |
| <img src="docs/sponsors/congeryanzhi.png" width="64" height="64" alt="从而言之y" /><br />**从而言之y** | <img src="docs/sponsors/bozi.png" width="64" height="64" alt="波子汽水" /><br />**波子汽水** | <img src="docs/sponsors/cong12110.png" width="64" height="64" alt="cong12110" /><br />**cong12110**<br />**大力支持 · 4 次** |
| <img src="docs/sponsors/shencha.png" width="64" height="64" alt="参苓" /><br />**参苓** | <img src="docs/sponsors/taibai.png" width="64" height="64" alt="太白猕猴桃🥝" /><br />**太白猕猴桃🥝** | <img src="docs/sponsors/murong.png" width="64" height="64" alt="慕容狗尾巴草" /><br />**慕容狗尾巴草** |
| <img src="docs/sponsors/xiaohongshu-66d7cb02.png" width="64" height="64" alt="小红薯66D7CB02" /><br />**小红薯66D7CB02** | <img src="docs/sponsors/gui-fei.png" width="64" height="64" alt="贵妃刷红薯" /><br />**贵妃刷红薯** | <img src="docs/sponsors/xie-huang-tang-bao.png" width="64" height="64" alt="想吃蟹黄汤包" /><br />**想吃蟹黄汤包** |
| <img src="docs/sponsors/wu-suo-bu-cheng-win.png" width="64" height="64" alt="无所不成win" /><br />**无所不成win** | <img src="docs/sponsors/bu-ao-ye.png" width="64" height="64" alt="再也不熬夜了！" /><br />**再也不熬夜了！** | <img src="docs/sponsors/lucas.png" width="64" height="64" alt="LUCAS" /><br />**LUCAS** |
| <img src="docs/sponsors/zao-an-jiu-niu.png" width="64" height="64" alt="早安啾妞" /><br />**早安啾妞** | <img src="docs/sponsors/xiaoxiong.png" width="64" height="64" alt="小熊崽崽" /><br />**小熊崽崽** | <img src="docs/sponsors/qing-gong.png" width="64" height="64" alt="轻功踩塌别人房顶" /><br />**轻功踩塌别人房顶** |
| <img src="docs/sponsors/yi-zhi-hai-shen.png" width="64" height="64" alt="一只海参" /><br />**一只海参** | <img src="docs/sponsors/mao-shua-o.png" width="64" height="64" alt="毛刷O（限流版）" /><br />**毛刷O（限流版）** | <img src="docs/sponsors/xin-dong-224.png" width="64" height="64" alt="心动224" /><br />**心动224** |
| <img src="docs/sponsors/mo-er-shi-shang.png" width="64" height="64" alt="摩尔时尚秋季刊特约模特" /><br />**摩尔时尚秋季刊特约模特** | <img src="docs/sponsors/genm.png" width="64" height="64" alt="Genm幻梦" /><br />**Genm幻梦** | <img src="docs/sponsors/dandan.png" width="64" height="64" alt="DanDan" /><br />**DanDan** |
| <img src="docs/sponsors/sha-shi-hou-chi-fan.png" width="64" height="64" alt="啥时候吃饭" /><br />**啥时候吃饭** | <img src="docs/sponsors/wan-dou.png" width="64" height="64" alt="豌豆豌豆豌豆嘭" /><br />**豌豆豌豆豌豆嘭** | <img src="docs/sponsors/bai-cai.png" width="64" height="64" alt="白菜" /><br />**白菜** |
| <img src="docs/sponsors/bin-go.png" width="64" height="64" alt="边个仲唔訓" /><br />**边个仲唔訓** | <img src="docs/sponsors/ban-wan-la-ba-zhou.png" width="64" height="64" alt="半碗腊叭粥" /><br />**半碗腊叭粥** | <img src="docs/sponsors/wang-zhi-lv.png" width="64" height="64" alt="王之绿" /><br />**王之绿** |
| <img src="docs/sponsors/chun-bai.png" width="64" height="64" alt="純白" /><br />**純白** | <img src="docs/sponsors/me.png" width="64" height="64" alt="メ" /><br />**メ** | |

## 素材赞助鸣谢

感谢以下朋友对官方素材整理、素材处理和测试工作的支持。

| | |
| :---: | :---: |
| <img src="docs/sponsors/shuquan.png" width="64" height="64" alt="叔权" /><br />**叔权** | |

## 素材声明与免责声明

本项目是摩尔庄园爱好者制作的非官方同人桌宠，与淘米公司无隶属或官方合作关系。《摩尔庄园》相关角色、图片、动画、家具、音乐及音效等官方素材，其著作权及相关权利归淘米公司及相应权利人所有。

项目基于官方公开可获取的素材、公开资源归档，以及其他免费公开素材进行学习与同人创作；其他素材按各自原有许可使用。本项目不主张原版素材的所有权，素材来源与本地适配记录见 [ASSETS.md](ASSETS.md)。

**如有侵权，请通过 [GitHub Issues](https://github.com/Vinci-217/mole-baby/issues) 联系作者，作者将在核实后及时删除或调整相关内容。**

感谢淘米公司与《摩尔庄园》原制作团队带来的角色、素材和童年回忆，也感谢公开资源的整理者、Token 赞助者，以及参与测试和反馈的玩家。
