# 小屋与资料页共用图标

- navigation.png 按第八版的绘图说明重新生成，由图像模型依据项目原图修整。上排为背包、商店，下排为学院、聊天。背包和商店补齐文字遮住的底边，学院去掉外圈，聊天保留双横线。参考文件依次为 public/assets/original 中的 ui/toolbar-bag-normal.png、room-icons/shop.png、room-icons/school.png 和 ui/toolbar-talk-normal.png。
- memories.png、rules.png 和 history.png 来自项目 public/assets/original/official/files/module/lahmClassRoom/lahmClassRoom.swf 的 DefineButton2 133、118 和 137，取 1_up 状态，保留透明画布。通过 FFDec 26.4.0 的 -zoom 2 -export button 导出。用于回忆、状态规则、变化记录是本项目的设计选择。
- 其他入口沿用 public/assets/original 中的单图。CSS 的图集坐标以原始像素计，两个入口共用同一套定位。
