# CREMA-D 学习笔记

项目：CheyneyComputerScience/CREMA-D

论文：CREMA-D: Crowd-sourced Emotional Multimodal Actors Dataset

## 核心价值

CREMA-D 是一个众包标注的多模态演员情绪数据库。它对本项目非常重要，因为它明确区分了三种感知通道：

- voice only，只有声音
- face only，只有脸部画面
- audio-visual，声音 + 画面

这正好对应本项目后续应支持的三种训练模式：

```text
audio-only
visual-only
audio-visual fusion
```

## 数据规模

GitHub README 说明：

- 7,442 个 original clips
- 91 名演员
- 48 男、43 女
- 年龄 20 到 74
- 种族/族裔多样
- 12 句固定句子
- 6 种情绪
- 4 种情绪等级
- 2,443 名众包参与者参与评分
- 每个参与者评分 90 个 clips
- 每个参与者包含 30 audio、30 visual、30 audio-visual
- 95% clips 超过 7 个评分

对本项目的启发：

- 数据库应保存演员/人群元数据，用于评估偏差。
- 每个片段应有音频、视觉、融合三路质量/标签。
- 众包投票比单标签更适合训练软标签。

## 情绪类别

CREMA-D 包含 6 种情绪：

- Anger
- Disgust
- Fear
- Happy/Joy
- Neutral
- Sad

本项目六类映射：

- Anger -> 愤怒
- Disgust -> 厌恶
- Happy/Joy -> 开心
- Sad -> 伤心

Neutral 保留为中性基线。

Fear 暂不映射到吃惊，作为 outside_target。

CREMA-D 没有：

- Surprise/吃惊
- Contempt/鄙夷

因此不能用于训练吃惊和鄙夷正样本。

## 情绪等级

CREMA-D 有 4 种 emotion levels：

- Low
- Medium
- High
- Unspecified

README 中还说明数值表示：

- Low = 20
- Medium = 50
- High = 80

对本项目的启发：

- 情绪强度可以作为连续目标。
- 可以把 Low/Medium/High 映射为 0.2/0.5/0.8。
- Unspecified 应保留，但训练时谨慎使用。

## 文件命名规则

CREMA-D 文件名结构：

```text
ActorID_Sentence_Emotion_Level.ext
```

示例：

```text
1001_DFA_ANG_XX.flv
```

字段含义：

- ActorID：4 位演员 ID
- Sentence：句子代码
- Emotion：情绪代码
- Level：情绪等级
- ext：flv/mp3/wav

情绪代码：

- ANG = Anger
- DIS = Disgust
- FEA = Fear
- HAP = Happy/Joy
- NEU = Neutral
- SAD = Sad

等级代码：

- LO = Low
- MD = Medium
- HI = High
- XX = Unspecified

## 12 句固定句子

CREMA-D 使用 12 句固定英文句子，例如：

- It's eleven o'clock
- That is exactly what happened
- I'm on my way to the meeting
- I wonder what this is about
- The airplane is almost full
- Maybe tomorrow it will be cold
- I would like a new alarm clock
- I think I have a doctor's appointment
- Don't forget a jacket
- I think I've seen this before
- The surface is slick
- We'll stop in a couple of minutes

对本项目的启发：

- 固定文本可以减少语义差异，让模型更关注声音情绪。
- 后续如果采集中文自有数据，也可以设计固定句子表。

## 评分文件

README 描述了多个重要文件：

### processedResults/tabulatedVotes.csv

包含每个文件的投票统计：

- A：Anger response count
- D：Disgust response count
- F：Fear response count
- H：Happy response count
- N：Neutral response count
- S：Sad response count
- numResponses
- agreement
- emoVote
- meanEmoResp
- meanAngerResp
- meanDisgustResp
- meanFearResp
- meanHappyResp
- meanNeutralResp
- meanSadResp
- normalized mean response fields

这对本项目很重要，因为它提供了：

- 软标签投票分布
- 多类强度均值
- agreement 质量指标

### processedResults/summaryTable.csv

包含：

- VoiceVote
- VoiceLevel
- FaceVote
- FaceLevel
- MultiModalVote
- MultiModalLevel

这直接支持三路模型训练：

- 声音模型
- 视觉模型
- 融合模型

### VideoDemographics.csv

包含：

- ActorID
- Age
- Sex
- Race
- Ethnicity

这对偏差评估重要。

## 许可

GitHub README 说明 CREMA-D 使用：

- Open Database License，ODbL 1.0
- Database Contents License，DbCL 1.0

对本项目的影响：

- 可以作为公开研究数据来源。
- 仍应尊重许可证要求。
- 如果后续导出 derived data，需要明确来源和许可责任。

## 对本项目的设计启发

### 1. 三路标签非常重要

CREMA-D 的 VoiceVote、FaceVote、MultiModalVote 对我们非常有用。

未来数据库应支持：

```json
{
  "audioLabelDistribution": {},
  "visualLabelDistribution": {},
  "fusionLabelDistribution": {}
}
```

这样可以训练：

- 纯声音情绪模型
- 纯视觉表情模型
- 音视频融合模型

### 2. agreement 可作为质量权重

agreement 表示标注者一致性。

训练时可以：

- 高 agreement 样本权重大。
- 低 agreement 样本作为不确定/混合情绪。
- agreement 低但投票分散的样本适合作为软标签。

### 3. 情绪强度可连续化

Low/Medium/High 可以映射：

```json
{
  "LO": 0.2,
  "MD": 0.5,
  "HI": 0.8,
  "XX": null
}
```

### 4. 没有吃惊和鄙夷

CREMA-D 不能训练 surprise 和 contempt 正样本。

但它可以帮助训练：

- 开心
- 愤怒
- 伤心
- 厌恶
- 中性
- 声音情绪强度

### 5. 可用于验证声音是否真的有用

因为 CREMA-D 有 audio-only、face-only、audio-visual 三种评分，我们可以比较：

- 声音独立判断是否可靠
- 脸部独立判断是否可靠
- 融合是否提升

## 推荐数据库字段

```json
{
  "sourceDataset": "CREMA-D",
  "fileName": "",
  "actorId": "",
  "sentenceCode": "",
  "sourceEmotionCode": "",
  "sourceLevelCode": "",
  "actor": {
    "age": null,
    "sex": "",
    "race": "",
    "ethnicity": ""
  },
  "sourceVotes": {
    "anger": 0,
    "disgust": 0,
    "fear": 0,
    "happy": 0,
    "neutral": 0,
    "sadness": 0,
    "numResponses": 0,
    "agreement": 0
  },
  "channelVotes": {
    "audio": {},
    "visual": {},
    "fusion": {}
  },
  "targetLabels": {
    "happy": 0,
    "anger": 0,
    "sadness": 0,
    "surprise": 0,
    "contempt": 0,
    "disgust": 0
  },
  "auxiliaryLabels": {
    "neutral": 0,
    "fear": 0
  },
  "quality": {
    "trainable": true,
    "agreement": 0,
    "hasAudio": true,
    "hasVisual": true
  }
}
```

## 结论

CREMA-D 对本项目的意义是：

> 它是训练和验证声音/视觉/音视频融合三路情绪模型的重要数据集。

它不能补足鄙夷和吃惊，但对开心、愤怒、伤心、厌恶和声音情绪强度非常有价值。
