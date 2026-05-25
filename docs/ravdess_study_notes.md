# RAVDESS 学习笔记

论文：The Ryerson Audio-Visual Database of Emotional Speech and Song (RAVDESS): A dynamic, multimodal set of facial and vocal expressions in North American English

DOI：10.1371/journal.pone.0196391

## 核心价值

RAVDESS 是一个经过验证的多模态情绪语音和歌曲数据库。它对本项目非常重要，因为它同时包含：

- 视频，人脸动态表情
- 音频，语音/歌声情绪
- 音视频同步
- 两种强度：normal 和 strong
- 情绪有效性、强度、真实性评分
- 音频视频、纯视频、纯音频三种格式

这正好补足本项目当前的声音分析方向。

## 数据规模

论文说明：

- 7356 个 recordings
- 24 名专业演员
- 12 男、12 女
- 北美英语口音
- 每名演员 104 个 vocalizations
- 每个 vocalization 导出成三种模态：audio-video、video-only、audio-only
- 4320 个 speech recordings
- 3036 个 song recordings

对本项目的启发：

- 数据库应该区分视觉、音频、音视频三种模态。
- 训练时可以分别训练视觉模型、声音模型、融合模型。
- 音频不是附属信息，而是独立有效的情绪通道。

## 情绪类别

RAVDESS speech 包含：

- neutral
- calm
- happy
- sad
- angry
- fearful
- surprise
- disgust

RAVDESS song 包含：

- neutral
- calm
- happy
- sad
- angry
- fearful

本项目六类映射：

- happy -> 开心
- angry -> 愤怒
- sad -> 伤心
- surprise -> 吃惊
- disgust -> 厌恶

RAVDESS 没有 contempt/鄙夷，因此不能用于训练鄙夷正样本。

neutral 和 calm 应作为基线类。

fearful 暂时作为 outside_target，不直接并入 surprise。

## 强度设计

RAVDESS 的重要特点之一是每个非 neutral 情绪都有两种强度：

- normal
- strong

论文强调强度是情绪识别中的重要因素。强度高的表达通常更容易识别，但 normal intensity 更接近日常表达。

对本项目的启发：

- 数据库不应只保存情绪类别，还应保存强度。
- 本项目六维输出应理解为强度分数，而不是单一类别。
- 音频特征中的音量、音高变化、压力估计都应与强度相关。

## Calm 的意义

RAVDESS 除了 neutral，还设计了 calm。

论文指出 neutral 有时会被感知为轻微负性，因此 calm 作为更接近 mild positive valence 的基线状态。

对本项目的启发：

- 不应只有“中性”基线。
- 可以增加 calm/baseline_positive 概念。
- 平静并不等于无情绪。

## 文件命名规则

RAVDESS 文件名由 7 个两位数字组成：

```text
Modality-Channel-Emotion-Intensity-Statement-Repetition-Actor
```

示例：

```text
02-01-06-01-02-01-12.mp4
```

含义：

- 02：video-only
- 01：speech
- 06：fearful
- 01：normal intensity
- 02：dogs statement
- 01：first repetition
- 12：第 12 个演员，偶数为女性

这对导入器非常重要。后续 RAVDESS 导入器可以直接从文件名解析：

- 模态
- speech/song
- 情绪
- 强度
- 语句
- 重复次数
- 演员 ID
- 性别

## 验证方式

RAVDESS 的每个刺激被评分 10 次，评分内容包括：

- 情绪类别
- 情绪强度
- 真实性 genuineness

论文还提供：

- proportion correct
- unbiased hit rate
- intensity
- genuineness
- goodness score
- confusion matrices
- raw validity responses

对本项目的启发：

- 后续训练样本不能只看标签，还要看质量。
- 可以用 goodness score 筛选高质量样本。
- 强度和真实性应作为训练权重或质量权重。

## 重要混淆现象

论文提到一些情绪混淆：

- calm 会被误认为 happy
- sad 会被误认为 neutral/calm
- happy 会被误认为 neutral/calm

对本项目非常重要：

- 伤心和中性/平静容易混淆。
- 开心和礼貌性平静状态也容易混淆。
- 不应把低强度开心、平静、轻微伤心硬分得太绝对。

这支持我们使用软标签和强度分数。

## FACS 的限制

论文指出，传统肌肉动作单元编码更适合相对静止的非语言表情，但 RAVDESS 涉及 vocal production。说话会引入大量口部运动，这些口型动作会和情绪动作混合。

这正好解释了我们项目当前的问题：

- 说话会导致嘴角不对称。
- 说话会导致张嘴、抿嘴、嘴唇压缩。
- 这些动作容易被误判成鄙夷、愤怒、厌恶或吃惊。

因此本项目需要区分：

```text
语音口型动作
vs
情绪面部动作
```

## 对当前项目的设计调整

### 1. 增加 vocal channel 字段

建议数据库记录：

```json
{
  "vocalChannel": "speech",
  "modality": "audio_visual",
  "emotionIntensity": "normal",
  "genuineness": null,
  "goodness": null
}
```

### 2. 声音特征应升级

当前项目只提取：

- level
- pitch
- pitchChange
- stress

后续应增加：

- pitch mean
- pitch variance
- energy mean
- energy variance
- speaking rate
- pause ratio
- spectral centroid
- jitter
- shimmer
- voiced ratio

### 3. 片段级音视频融合

RAVDESS 说明音频和视觉都可以单独成立，也可以融合。

本项目训练应支持：

```text
visual-only
audio-only
audio-visual fusion
```

### 4. 强度作为训练目标

RAVDESS 有 normal/strong 强度标签。

本项目可以把强度作为：

- 样本权重
- 情绪分数目标
- arousal 辅助目标

### 5. 引入 genuineness/真实性

RAVDESS 有真实性评分。

本项目采集影视剧数据时，演员表演可能很强但不一定自然。后续可以增加：

```json
{
  "acted": true,
  "genuineness": null
}
```

## RAVDESS 对六类的贡献

### 开心

支持 speech/song/audio/video/AV。

适合训练开心声音特征和笑容同步特征。

### 愤怒

支持 speech/song/audio/video/AV。

适合训练高 arousal 负性声音和面部表现。

### 伤心

支持 speech/song/audio/video/AV。

适合训练低能量、低音高、慢速语音等声音特征。

### 吃惊

仅 speech 中有 surprise。

适合训练短时高 arousal 表现。

### 厌恶

仅 speech 中有 disgust。

适合训练厌恶的语音和视觉表现。

### 鄙夷

不支持 contempt。

不能作为鄙夷正样本。

## 对我们采集电视剧/电影的启发

你现在采集的数据应增加类似 RAVDESS 的字段：

- 是否 speech
- 是否 music/song
- 是否只有视觉
- 是否有音频
- 情绪强度估计
- 真实性/表演感
- 片段质量分数

特别要注意：影视剧中大量说话口型会干扰面部识别，因此音频和口型需要一起分析。

## 导入建议

如果后续下载 RAVDESS：

1. 从文件名解析标签。
2. 按 modality 分成 AV、VO、AO。
3. 对 AV/VO 提取人脸特征序列。
4. 对 AV/AO 提取音频特征序列。
5. 保存 intensity。
6. 保存 actor、gender、statement、repetition。
7. 排除或保留 fear/calm/neutral 作为辅助标签。
8. 不保存原始媒体，只保存结构化特征。

## 结论

RAVDESS 对本项目的意义是：

> 它提供了声音情绪和音视频融合训练的标准范例。

它让我们确认：后续模型不能只看脸，还要把声音作为独立通道，并且要区分情绪动作和说话口型动作。
