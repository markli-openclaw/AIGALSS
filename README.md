# AI 智能眼镜手机测试版原型

这是第一版浏览器原型，用手机或电脑摄像头、麦克风实时捕捉人脸关键点和声音特征，自动建立或读取本地基线后输出六类实验性状态：

- 开心
- 愤怒
- 伤心
- 吃惊
- 鄙夷
- 厌恶

这些输出不是读心结果，只是基于面部微变化、眼部变化、嘴部变化、短时动作波动和语音声学特征的概率提示。当前版本是规则原型，后续可替换为基于心理学数据和标注样本训练出的模型。

## 文件

- `index.html`：页面结构
- `styles.css`：手机端界面
- `app.js`：摄像头、MediaPipe 人脸关键点、基线和状态推断逻辑
- `analyzer.html`：视频数据分析工具
- `analyzer.css`：视频分析工具界面
- `analyzer.js`：视频逐帧分析、特征提取、JSON/CSV 导出
- `inspector.html`：JSON 数据质量检查器
- `inspector.css`：数据检查器界面
- `inspector.js`：统计帧数、人脸检测率、六类分数和质量提示
- `capture.html`：桌面端视频音频特征采集工具
- `capture.css`：采集工具界面
- `capture.js`：屏幕/标签页采集、特征入库、JSON/CSV 导出
- `manager.html`：数据库管理和清洗工具
- `manager.css`：数据库管理界面
- `manager.js`：批次统计、筛选、清洗导出
- `labeler.html`：批次级人工标签工具
- `labeler.css`：人工标签界面
- `labeler.js`：标签保存、标签表导出、带标签训练数据导出
- `emotion_sources.json`：六类情绪公开样本来源库
- `sources.html`：公开样本来源查看页
- `sources.css`：样本来源页面样式
- `sources.js`：样本来源筛选和展示逻辑
- `docs/affectnet_study_notes.md`：AffectNet 论文学习笔记
- `affectnet_mapping.json`：AffectNet 标签到本项目六维情绪的映射规范
- `docs/ferplus_study_notes.md`：FERPlus 学习笔记
- `ferplus_mapping.json`：FERPlus 投票标签到本项目六维软标签的映射规范
- `docs/ckplus_study_notes.md`：CK+ 学习笔记
- `ckplus_mapping.json`：CK+ 情绪和 FACS/AU 到本项目六维情绪的映射规范
- `docs/dfew_study_notes.md`：DFEW 学习笔记
- `dfew_mapping.json`：DFEW 动态视频标签到本项目六维情绪的映射规范
- `docs/mafw_study_notes.md`：MAFW 学习笔记
- `mafw_mapping.json`：MAFW 多模态复合情绪到本项目六维情绪的映射规范
- `docs/ravdess_study_notes.md`：RAVDESS 学习笔记
- `ravdess_mapping.json`：RAVDESS 音视频情绪标签到本项目六维情绪的映射规范
- `docs/cremad_study_notes.md`：CREMA-D 学习笔记
- `cremad_mapping.json`：CREMA-D 音频/视觉/融合三路情绪标签到本项目六维情绪的映射规范
- `docs/ferv39k_study_notes.md`：FERV39k 学习笔记
- `ferv39k_mapping.json`：FERV39k 多场景动态视频标签到本项目六维情绪的映射规范
- `docs/casme2_study_notes.md`：CASME II 学习笔记
- `casme2_mapping.json`：CASME II 微表情事件到本项目六维情绪的映射规范
- `docs/samm_long_study_notes.md`：SAMM Long Videos 学习笔记
- `samm_long_mapping.json`：SAMM Long Videos 微/宏表情 spotting 到本项目事件数据库的映射规范
- `database_v2_schema.json`：AI 眼镜情绪数据库 V2 JSON Schema
- `database_v2_example.json`：V2 示例记录
- `docs/database_v2_design.md`：V2 数据库设计文档

## 电脑测试

在项目目录启动一个本地服务器，然后用浏览器打开：

```powershell
python -m http.server 8080
```

浏览器访问：

```text
http://localhost:8080
```

视频分析工具访问：

```text
http://localhost:8080/analyzer.html
```

数据检查器访问：

```text
http://localhost:8080/inspector.html
```

数据库采集工具访问：

```text
http://localhost:8080/capture.html
```

数据库管理工具访问：

```text
http://localhost:8080/manager.html
```

人工标签工具访问：

```text
http://localhost:8080/labeler.html
```

样本来源库访问：

```text
http://localhost:8080/sources.html
```

## 手机测试

手机摄像头权限通常要求 HTTPS。最简单的早期测试方式：

1. 电脑和手机连接同一个 Wi-Fi。
2. 在电脑项目目录运行本地服务器。
3. 用支持 HTTPS 隧道的工具把本地 8080 暴露给手机，例如 Cloudflare Tunnel、ngrok 或局域网 HTTPS 服务器。
4. 手机浏览器打开对应 HTTPS 地址。

如果只是电脑浏览器测试，`localhost` 可以直接使用摄像头。

## 使用方式

1. 打开页面。
2. 点击“启动”。
3. 授权摄像头。
4. 授权麦克风。
5. 面部进入画面后，系统会直接开始分析。
6. 观察主脸方框旁边浮动显示的 TOP 1 / TOP 2 情绪值，以及底部声音条变化。
7. 点击“重新基线”可以清除本地基线，并用下一张清晰脸重新校准。

实时测试页现在采用多脸小方框追踪。检测到多人时会显示多个追踪框，但情绪数值暂时以主脸为准。界面只在主脸方框旁浮动显示当前最高的两个情绪分数，完整六维数据仍保留在计算逻辑中。前后摄像头可用右上角“↻ 后摄 / 前摄”按钮切换。

实时测试页底部提供“户外采集”面板。点击“采集”后会按约 2 fps 记录主脸结构化特征、声音特征、六维分数和人脸/音频/光照质量提示；点击“结束”后可导出符合 V2 思路的 JSON。该模式仍然不保存原始视频、原始音频或原始图片。

## 声音分析

实时测试页会在本地分析麦克风声音，不上传音频内容。当前提取：

- 音量强度
- 基础音高，用柱状起伏显示
- 声音波动，用波形显示
- 声音压力估计

声音分数作为辅助证据融合进六类表情分数，权重低于面部视觉特征。

## 视频数据分析工具

打开 `analyzer.html` 后可以选择本地视频，工具会在浏览器里逐帧分析：

- 提取 MediaPipe 468 点人脸关键点
- 计算眼睛、嘴角、嘴宽、眉毛、头部方向等几何特征
- 输出开心、愤怒、伤心、吃惊、鄙夷、厌恶六类实验分数
- 导出 JSON：包含每帧关键点、特征、分数和视频信息
- 导出 CSV：适合后续做表格分析和训练前处理

建议先用 10 fps 采样。长视频可以先剪成 5 到 20 秒片段再分析，速度更稳定。

## JSON 数据检查器

打开 `inspector.html` 后选择视频分析工具导出的 JSON 文件，可以看到：

- 总帧数
- 有效人脸帧
- 人脸检测率
- 开心、愤怒、伤心、吃惊、鄙夷、厌恶的平均值和最高值
- 每种表情峰值出现的时间点
- 数据是否适合进入后续整理或训练流程

## 视频音频数据库采集工具

打开 `capture.html` 后，可以采集影视/短视频画面，也可以切换成户外手机摄像头采集。工具只保存结构化特征，不保存原始视频、音频或图片。

室内/影视采集：

1. 在另一个浏览器标签页或窗口播放视频。
2. 打开 `capture.html`。
3. 点击“室内预设”。
4. 填写来源备注、场景说明、光照、噪声等信息。
5. 点击“开始采集”。
6. 浏览器会提示选择要共享的标签页、窗口或屏幕。
7. 选择正在播放视频的页面，并勾选“共享音频”。
8. 工具会按采样帧率提取人脸特征、声音特征和六类分数。

户外采集：

1. 手机打开 `capture.html`。
2. 点击“户外预设”。
3. 按实际情况调整光照、噪声、人群、主体备注。
4. 点击“开始采集”。
5. 授权摄像头和麦克风。
6. 工具会直接调用手机后置摄像头和麦克风采集结构化特征。

采集结果存入浏览器本地 IndexedDB。点击“导出 V2 JSON”可导出统一数据库 V2 格式，包含 sources、clips、scene、device、quality、frames、AU 证据、事件候选和六维弱标签。点击“导出 JSON”会导出旧版原始行格式，点击“导出 CSV”方便表格查看。

默认不保存原始视频或原始音频，只保存可训练用的结构化特征。勾选“保存 468 点坐标”后，JSON 体积会明显变大。

## 数据库管理工具

打开 `manager.html` 后可以：

- 读取浏览器本地 IndexedDB 采集数据
- 导入已导出的 JSON 数据
- 按来源备注筛选
- 按主表情和最低分数筛选
- 只保留人脸帧
- 查看每个采集批次的人脸检测率、音频有效率和质量建议
- 从当前视图移除低质量批次
- 导出清洗后的 JSON/CSV

## 人工标签工具

打开 `labeler.html` 后可以按采集批次打人工标签：

- 读取浏览器本地数据库
- 导入已导出的 JSON 数据
- 查看每个批次的人脸检测率、音频有效率和六类分布
- 给每个批次标注真实标签
- 设置标签置信度
- 添加备注
- 导出标签表 CSV
- 导出带人工标签的 JSON 训练数据

由于系统不保存原始视频和音频，人工标签是批次级标签。建议采集时每个批次只包含一种主要场景或主要情绪。

## 公开样本来源库

打开 `sources.html` 可以查看开心、愤怒、伤心、吃惊、鄙夷、厌恶六类情绪对应的公开研究数据集来源。

来源库只记录数据集信息、六类情绪映射、模态、用途和访问方式，不保存或再分发原始图片、视频、音频。后续下载或申请到公开数据集后，应通过本项目的视频/音频分析工具提取结构化特征，再进入统一数据库。

## AffectNet 学习资料

项目已整理 AffectNet 论文学习笔记和标签映射：

- `docs/affectnet_study_notes.md`
- `affectnet_mapping.json`

AffectNet 的关键启发是：表情不应只做单一分类，还应保留 valence/arousal 连续维度。本项目后续训练目标应逐步升级为六维情绪强度 + valence + arousal。

## FERPlus 学习资料

项目已整理 FERPlus 学习笔记和标签映射：

- `docs/ferplus_study_notes.md`
- `ferplus_mapping.json`

FERPlus 的关键启发是：同一张脸可以有多个标注者投票结果，因此训练目标应使用软标签分布，而不是单一硬标签。这支持本项目的六维情绪强度模型。

## CK+ 学习资料

项目已整理 CK+ 学习笔记和 AU 映射：

- `docs/ckplus_study_notes.md`
- `ckplus_mapping.json`

CK+ 的关键启发是：六类情绪不应直接从几何特征跳转判断，而应先估计 FACS 动作单元证据，再融合成六维情绪强度。它可以帮助降低鄙夷、厌恶、伤心等类别的误判。

## DFEW 学习资料

项目已整理 DFEW 学习笔记和标签映射：

- `docs/dfew_study_notes.md`
- `dfew_mapping.json`

DFEW 的关键启发是：电影/电视剧类数据更适合组织成视频片段级动态数据库。后续训练应支持“片段级标签或分布 + 帧级特征序列”，而不是只用单帧特征训练。

## MAFW 学习资料

项目已整理 MAFW 学习笔记和标签映射：

- `docs/mafw_study_notes.md`
- `mafw_mapping.json`

MAFW 的关键启发是：真实视频情绪应按多模态、复合情绪、分布标签和描述文本来组织。它包含 Contempt/鄙夷，是补足本项目动态鄙夷样本的重要来源。

## RAVDESS 学习资料

项目已整理 RAVDESS 学习笔记和标签映射：

- `docs/ravdess_study_notes.md`
- `ravdess_mapping.json`

RAVDESS 的关键启发是：声音情绪应作为独立通道训练，并与视频表情融合。它还提供 normal/strong 强度设计、真实性评分和音频/视频/音视频三种模态，对本项目的声音特征升级很重要。

## CREMA-D 学习资料

项目已整理 CREMA-D 学习笔记和标签映射：

- `docs/cremad_study_notes.md`
- `cremad_mapping.json`

CREMA-D 的关键启发是：同一片段可以分别有 voice-only、face-only、audio-visual 三路众包评分，因此它适合训练并验证声音模型、视觉模型和音视频融合模型。它不包含吃惊和鄙夷，不能作为这两类的正样本来源。

## FERV39k 学习资料

项目已整理 FERV39k 学习笔记和标签映射：

- `docs/ferv39k_study_notes.md`
- `ferv39k_mapping.json`

FERV39k 的关键启发是：真实视频表情识别必须考虑场景差异。后续数据库需要增加 scenario/scene 字段，并支持跨场景验证。

## CASME II 学习资料

项目已整理 CASME II 学习笔记和标签映射：

- `docs/casme2_study_notes.md`
- `casme2_mapping.json`

CASME II 的关键启发是：微表情是 onset-apex-offset 的短时事件，不是单帧分类任务。后续数据库需要增加 micro_event 事件层。

## SAMM Long Videos 学习资料

项目已整理 SAMM Long Videos 学习笔记和事件映射：

- `docs/samm_long_study_notes.md`
- `samm_long_mapping.json`

SAMM Long Videos 的关键启发是：智能眼镜需要在连续视频中先发现微/宏表情事件，再识别事件，而不是只分析人工裁剪好的表情片段。

## AI 眼镜数据库 V2

项目已建立统一数据库 V2 标准：

- `database_v2_schema.json`
- `database_v2_example.json`
- `docs/database_v2_design.md`

V2 标准坚持不保存原始视频、原始音频、原始图片，只保存结构化特征和标签。它支持来源、场景、设备、片段、帧特征、音频特征、AU 证据、微/宏表情事件、六维情绪强度、valence/arousal、质量控制和训练划分。

## PWA 离线模式

项目已支持 PWA：

- `manifest.webmanifest`
- `sw.js`
- `pwa.js`
- `pwa.css`
- `icons/icon.svg`

使用方式：

1. 重新上传整个 `AIGALSS` 文件夹到 Netlify Drop。
2. 用手机打开新的 Netlify 地址。
3. 等页面完整加载一次。
4. 打开浏览器菜单。
5. 选择“添加到主屏幕”或“添加到桌面”。
6. 后续可从手机桌面图标启动。

第一次加载必须联网。加载成功后，核心页面会被缓存。MediaPipe 外部模型和 CDN 脚本仍建议在有网络时先启动测试一次，让浏览器缓存相关资源。

## 下一步

- 加入保罗·艾克曼基础情绪和 FACS 动作单元映射。
- 加入语音情绪特征：语速、停顿、音高变化。
- 加入姿态识别：头部后撤、身体转向、肩颈紧张。
- 保存测试数据，用于后续训练更稳定的模型。
- 把网页封装成手机 App，方便调用摄像头和本地模型。
- 户外采集模式已加入实时页，后续可以继续完善批次标签、场景选项和离线本地入库。
