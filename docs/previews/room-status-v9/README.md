# 拉姆小屋 V9 · 状态页交互稿基本定稿

快照时间为 **2026-12-31 23:22:39 北京时间（UTC+08:00）**。分支为 `preview/room-status-v9-20261231-232239-cst`，基于 `main` 的 `4c8f284a`。本次保存供后续设计和开发使用，尚未合并或发版。

下载 [tabs.html](./tabs.html) 后用浏览器打开，默认进入状态页。页面内嵌素材，无需安装、登录或领养。所有操作都使用示例数据，刷新即可重置。

![状态页桌面预览](./1140-status.png)

[手机端低落心情](./390-low.png) · [背包设计稿](./1140-bag.png)

## 进度

| 模块 | 当前状态 |
| --- | --- |
| 状态面板 | 交互稿已基本定稿。保留改名、相识日期、六项状态、规则和变化记录。点击拉姆触发摸摸，点击音符爱心回应心情。 |
| 小屋与导航 | 项目预览代码已接入两排共用图标和固定外框。面板内可切换十个页面，长内容在内部滚动。 |
| 背包和商店 | 设计稿支持切换五类物品、查看效果、购买和使用。操作会更新模拟库存、状态值和变化记录。布局和操作仍待审阅。 |
| 其他页面 | 独立 HTML 只演示页面切换和部分操作。正式功能以项目代码为准。 |

接下来先打磨背包，再核对状态页设计稿与项目实现的差异。底部「模拟心情」仅用于设计评审。正式应用使用真实状态与存档。

## 关键文件

- `e2415c25` 加入 V9 导航和状态卡。入口见 [RoomDock.tsx](../../../src/components/RoomDock.tsx) 和 [RoomPetPanel.tsx](../../../src/components/RoomPetPanel.tsx)。
- `fb7f52d4` 更新[小屋交互回归测试](../../../scripts/review-room-ui.cjs)，覆盖餐厅入口、背包和触屏拖放。
- 本目录保留独立交互稿、截图、源码和检查脚本。导航图标来源与重绘说明见[素材记录](../../../src/assets/room-nav/README.md)。摸摸和心情反馈使用项目自带的动作帧。

## 复核与续改

1. 直接打开 `tabs.html`。可在文件名后加 `#bag`、`#low` 或 `#home`，分别进入背包、低落状态和小屋。
2. 修改本目录的 `main.html`、`style.css` 或 `app.js`。如需重新生成，先在仓库根目录按项目流程准备好 `dist/assets`，再运行 `node docs/previews/room-status-v9/build.cjs`。
3. 在已安装项目依赖和 Playwright Chromium 的环境运行 `node docs/previews/room-status-v9/check.cjs`，检查 320、390 和 1140 像素宽度下的切页、心情、喂食、记录和改名。可通过 `CHROMIUM_PATH` 指定浏览器。
4. 如需测试链接，使用本地 HTTP 服务提供本目录，将 `ROOM_DESIGN_URL` 指向该服务的 `tabs.html`，运行 `node docs/previews/room-status-v9/links.cjs`。

快照 HTML 的 SHA-256 为 `bd4696330cec4fe9125da07c4cfa2aeeabe717752aae52a11eea5bc187a203a9`。
