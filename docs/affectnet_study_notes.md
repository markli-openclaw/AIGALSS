# AffectNet 学习笔记

论文：AffectNet: A Database for Facial Expression, Valence, and Arousal Computing in the Wild

## 核心结论

AffectNet 是一个大规模真实场景人脸情绪数据库。它的价值不只是“表情分类”，更重要的是同时提供：

- 离散情绪标签
- valence，情绪正负性
- arousal，情绪激活强度

这和本项目的方向高度一致：我们不应该只做“六选一分类”，而应该做六个维度的强弱输出，并保留连续情绪空间。

## 数据采集方式

论文描述 AffectNet 通过三大搜索引擎，使用 1250 个情绪相关关键词，并覆盖 6 种语言，采集超过 100 万张互联网人脸图片。约一半图像被人工标注。

这对我们的启发：

- 数据来源要多样化，不能只来自一种影视或一个场景。
- 关键词要覆盖情绪子类型，而不是只用“开心、愤怒”这种大类词。
- 需要记录来源和关键词，方便后期追踪数据偏差。

## 标签体系

AffectNet 常见标签包括：

- Neutral
- Happy
- Sad
- Surprise
- Fear
- Disgust
- Anger
- Contempt
- None
- Uncertain
- Non-Face

本项目当前目标六类：

- 开心 = Happy
- 愤怒 = Anger
- 伤心 = Sad
- 吃惊 = Surprise
- 鄙夷 = Contempt
- 厌恶 = Disgust

Fear 暂时不作为目标类，但不能简单丢弃。后续可以用于“惊吓/恐惧”和“吃惊”的区分研究。

Neutral 可以作为基线类。

None、Uncertain、Non-Face 不应进入训练正样本，应作为质量控制或排除标签。

## Valence / Arousal 的意义

Valence 表示情绪正负性，可理解为愉悦到不愉悦。

Arousal 表示情绪激活程度，可理解为平静到激动。

对本项目的意义：

- 开心通常 valence 偏正。
- 愤怒通常 valence 偏负、arousal 偏高。
- 伤心通常 valence 偏负、arousal 偏低或中低。
- 吃惊的 valence 可能正也可能负，但 arousal 通常较高。
- 鄙夷通常 valence 偏负，arousal 可中等。
- 厌恶通常 valence 偏负，arousal 可中高。

这说明只用六类名称不够。后续数据库应保存：

- 六类分数
- valence
- arousal
- 是否中性
- 是否不确定

## 对当前项目的设计调整

### 1. 不做单一硬标签

AffectNet 使用离散类别和连续 VA 双轨标注。我们的系统也应该避免把复杂片段硬压成一种情绪。

推荐训练目标：

```json
{
  "happy": 0.0,
  "anger": 0.0,
  "sadness": 0.0,
  "surprise": 0.0,
  "contempt": 0.0,
  "disgust": 0.0,
  "valence": 0.0,
  "arousal": 0.0
}
```

### 2. 保留无效类

AffectNet 中的 None、Uncertain、Non-Face 对质量控制很重要。

本项目应增加类似字段：

- validFace
- uncertain
- nonFace
- mixedEmotion
- trainable

### 3. 对六类分别建样本库

每个大类都有子类型。例如开心并不只是“笑”，它包括真实笑、礼貌笑、苦笑、尴尬笑、冷笑等。

数据库应按维度建设：

- happy_samples
- anger_samples
- sadness_samples
- surprise_samples
- contempt_samples
- disgust_samples

同一条样本可以属于多个维度。

### 4. 继续保留规则分数，但不能当真实标签

当前系统生成的六类分数可以作为初筛分数。

它适合用来：

- 找候选样本
- 排序
- 做弱标签
- 辅助人工复核

但它不能直接当成训练真值。

## AffectNet 导入建议

后续如果下载到 AffectNet 数据，应使用导入器完成：

1. 读取 AffectNet 原始标签。
2. 映射到本项目六类。
3. 保留 valence 和 arousal。
4. 排除 None、Uncertain、Non-Face。
5. 对 Fear 标记为 outside_target 或 fear_related。
6. 提取本项目统一特征。
7. 不保存原始图片，只保存结构化特征和标签。

## 项目数据库建议字段

```json
{
  "sourceDataset": "AffectNet",
  "sourceId": "",
  "sourceLabel": "Happy",
  "sourceValence": 0.0,
  "sourceArousal": 0.0,
  "targetLabels": {
    "happy": 1.0,
    "anger": 0.0,
    "sadness": 0.0,
    "surprise": 0.0,
    "contempt": 0.0,
    "disgust": 0.0
  },
  "quality": {
    "validFace": true,
    "uncertain": false,
    "nonFace": false,
    "trainable": true
  },
  "features": {},
  "landmarks": null,
  "audio": null
}
```

## 结论

AffectNet 给本项目最重要的启发是：不要把情绪理解成简单分类。后续模型应同时支持：

- 六类情绪强度
- 正负性 valence
- 激活度 arousal
- 不确定/混合状态
- 数据质量控制

这比单纯训练“开心、愤怒、伤心、吃惊、鄙夷、厌恶”六分类更科学。
