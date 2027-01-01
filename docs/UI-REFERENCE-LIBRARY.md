# 拉姆控件参考册

这份记录说明本轮使用的文件、取证方法和视觉试配。索引与预览放在本机 `local-assets/ui-review/`，不进网页包和安装包。运行环境重置时，可从同一项目版本重新生成。历史全库另见 [本地素材库](LOCAL-ASSET-LIBRARY.md)。

## 本轮核对

| 范围 | 结果 |
| --- | --- |
| 本地 SWF | 从 `public/assets/original/` 和 `research/references/` 读取 874 个文件。873 个匹配项目已有 SHA-256 回执，另一个是项目适配层 `official/controller.swf`。 |
| 按钮 | 16 个文件共 74 条定义。其中两份 lamubone.swf 内容相同。按来源内容去重后，15 份文件共 73 条定义。不同编号仍可能显示相同画面。 |
| 状态 | 每条导出 3 张视觉状态和 1 张命中区，共 292 张 PNG。4 个常态透明，保留给研究，不能把 292 张算作 292 种图标。 |
| 现有图片 | 67 张面板图、6 张小屋 PNG、60 张道具图。132 张核对通过。`items/180097.png` 在 petfood.xml 中有同编号物品，但未匹配图片摘要回执，标为待核。 |
| 参考册 | 73 个按钮条目加 133 张已有图片，共 206 条。可按编号、文件名、原提示和路径过滤。 |
| 公开目录 | [Miigon/RecMoleRes 固定提交](https://github.com/Miigon/RecMoleRes/tree/7a6d6b3c7037a85afb28ad6abd4d7f4adfddb5ff) 的完整目录有 21,523 个文件。本轮只获取目录元数据。64 个本地 SWF 路径与其中的文件内容匹配，去重后有 60 份。 |

公共镜像由社区维护，目录和版权授权是两件事。使用时应核对原权利及授权范围。仓库旧记录中的完整缓存未在本次工作区发现。本次没有恢复完整镜像，也没有向外部服务上传素材。

## 来源和方法

- 官方缓存清单见 `public/assets/original/official/manifest.json`、同目录 README 和 `research/ram-official-swf-sweep-2026-11-06.md`。本次直接读取项目已有文件。清单保留原始相对路径，按本地 SHA-256 复核。课堂文件没有匹配到固定镜像的同内容条目。
- 用户提供的动作包见 `research/references/uploaded-lamu-actions/sources.json`。保留 ZIP 内目录与每个文件的摘要。同目录下的 `icons/sources.json` 是另一批道具来源，单独核对。
- 留言板、餐厅、飞行、调色、元素技能与小屋画板各有项目回执。扫描表的 receipt 和 origin 分别指向回执和当时记录的来源。相同文件的第二个路径保存在 aliases。
- 旧面板图的文件、编号、状态和缩放来自 `public/assets/original/ui/manifest.json`，其来源与历史导出方法见同目录 SOURCES.md。小屋图读 `room-icons/sources.json`，道具读 `items/sources.json` 及上述 icons 回执。原网页商标照片不在本册范围内。
- 只对项目内的本地 SWF 做静态分析。复用项目 `library.decode_swf` 统计按钮标签，JPEXS Free Flash Decompiler 26.4.0 将这些按钮按两倍尺寸渲染到独立目录。没有执行 ActionScript，也没有提取音频。Pillow 只读检查透明边界，原图保持不变。
- 按钮状态分别为 `1_up` 常态、`2_over` 悬停、`3_down` 按下和 `4_hittest` 命中区。参考册的原提示来自目视核对悬停帧。没有可确认提示的条目保留模块名和编号。

## 这次试配

来源为 `public/assets/original/official/files/module/lahmClassRoom/lahmClassRoom.swf`，SHA-256 为 `7c935c473373cb6cd96a36eb33bc2383028fc261ad45b56fa80801d80f6a3a65`。源文件由项目提供。原提示与新用途分别记录如下。

| 编号 | 原提示 | 状态页试配 | 常态 PNG 宽高 | 可见边界，右下不含 |
| --- | --- | --- | --- | --- |
| 152 | 联谊 | 回应心情 | 121 × 140 | 5, 33, 115, 135 |
| 118 | 开始上课 | 状态规则 | 160 × 137 | 47, 23, 155, 131 |
| 137 | 教学档案 | 变化记录 | 157 × 133 | 35, 21, 151, 127 |

交互稿只用三枚常态原图，网页按透明边界居中。悬停提示、按键反馈、日期卡与点击后的内容为项目适配。原悬停图含课堂用语，因此仅供参考。记录列表用示例数据。更多选图理由见 [绘图技能](../skills/mole-classic-art/references/ui-icons.md)。

## 本地复查

本次使用 Python 3.12、Pillow 13.0、Java 21 和 [JPEXS 26.4.0](https://github.com/jindrapetrik/jpexs-decompiler/releases/tag/version26.4.0)。本轮校验的 ffdec_26.4.0.zip SHA-256 为 `56ce960aeafc7caf034e2052ba49f878a883f7c7ca690da6eeffca9587b5e4b9`。项目根目录下运行以下命令。第一次生成时将参数指向解压目录中的 ffdec.jar。

```sh
python3 scripts/client-library/review_ui.py --ffdec /workspace/scratch/ui-audit/ffdec/ffdec.jar
```

保留按钮缓存后可离线运行 `python3 scripts/client-library/review_ui.py`。输出目录包含以下文件。

| 文件 | 内容 |
| --- | --- |
| index.html | 可独立打开的本地参考册，点击卡片查看图片、编号和回执路径 |
| scan.json | 每个本地 SWF 的摘要、回执、按钮数、镜像中内容相同的路径 |
| buttons.json | 来源、别名、编号及各状态的相对路径、摘要、图片尺寸和边界 |
| images.json | 项目已有图片的摘要与核对状态 |
| buttons/ | 按来源 SHA-256 分目录保留静态渲染 |
| remote-tree.json | 本轮保存的可选 GitHub 目录元数据。未提供时 archiveMatches 为 null，已比对但无匹配时为 []。 |

目录元数据来自 [GitHub Git Trees API](https://api.github.com/repos/Miigon/RecMoleRes/git/trees/7a6d6b3c7037a85afb28ad6abd4d7f4adfddb5ff?recursive=1)。检查提交标识和 truncated 标记后，按 Git blob 标识比对文件内容。相同内容不能证明下载渠道。程序不联网，只读取本机已有的文件。
