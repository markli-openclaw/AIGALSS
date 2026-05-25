# DFEW 学习笔记

项目：jiangxingxun/DFEW

论文：DFEW: A Large-Scale Database for Recognizing Dynamic Facial Expressions in the Wild

## 核心价值

DFEW 是一个动态表情视频数据集，来源是电影片段。它和本项目当前采集方式非常接近：

- 都是视频片段。
- 都来自真实/半真实影视场景。
- 都存在光照变化、遮挡、姿态变化、说话口型等干扰。
- 都需要处理一段时间内的情绪变化，而不是单帧表情。

因此 DFEW 对本项目最重要的启发是：

> 表情数据库不应只保存单帧特征，而应保存视频片段级动态特征和情绪分布。

## 数据规模和标注

DFEW 官网说明：

- 16,372 个具有挑战性的视频片段。
- 视频片段来自电影。
- 存在极端光照、遮挡、姿态变化等干扰。
- 每个视频片段由专家标注者独立标注 10 次。
- 每个片段提供 7 维表情分布向量。
- 同时提供经典七类离散表情的 single-labeled annotation。

这和 FERPlus 一样，说明真实表情数据应保留“分布”，不要压成单标签。

## 七类标签

DFEW GitHub README 中给出的标签编号：

```text
1: Happy
2: Sad
3: Neutral
4: Angry
5: Surprise
6: Disgust
7: Fear
```

本项目六类映射：

- Happy -> 开心
- Sad -> 伤心
- Angry -> 愤怒
- Surprise -> 吃惊
- Disgust -> 厌恶

Neutral 保留为基线。

Fear 暂时保留为 outside_target，不直接并入 Surprise。

DFEW 没有 Contempt/鄙夷，因此不能作为鄙夷正样本来源。

## 数据结构

GitHub README 中要求单标签样本结构类似：

```text
data_affine/single_label/
  data/
    00001/
      00001_00001.jpg
      ...
    16372/
      16372_00001.jpg
      ...
  label/
    single_trainset_1.csv
    ...
    single_trainset_5.csv
    single_testset_1.csv
    ...
    single_testset_5.csv
```

这说明 DFEW 常用方式是把每个视频片段预处理成帧序列。

对本项目的启发：

- 每个采集批次应视为一个 video clip。
- 每个批次下有多帧结构化特征。
- 数据库应保存 clip/session 级标签和 frame 级特征。
- 训练时可以从每个 clip 采样固定帧数。

## 训练和评估

DFEW 使用 5-fold cross-validation。

代码中提供的标签文件包括：

- single_trainset_1.csv 到 single_trainset_5.csv
- single_testset_1.csv 到 single_testset_5.csv

评估指标：

- WAR：Weighted Average Recall，也就是常规准确率。
- UAR：Unweighted Average Recall，即每类召回率平均，更关注类别均衡。

对本项目的启发：

- 不能只看整体准确率，因为开心/中性可能样本最多。
- 后续训练应同时看每一类表现。
- UAR 比单纯 accuracy 更适合我们的六类均衡目标。

## 与本项目目标的关系

DFEW 非常适合帮助我们处理：

- 动态视频表情
- 影视场景表情
- 说话时的口型干扰
- 光照变化
- 头部姿态变化
- 片段级情绪分布

它不适合直接解决：

- 鄙夷/Contempt，因为没有该标签。
- 微表情，因为 DFEW 是普通动态表情视频，不是高帧率微表情库。
- 音频情绪，因为官方主要任务是视觉动态表情，虽然视频源来自电影，但 DFEW 标准任务不以音频为主。

## 对当前数据库的调整建议

### 1. 增加 clip/session 级标签

本项目现在的采集批次可以直接对应 DFEW 的 video clip。

建议每个批次增加：

```json
{
  "clipLabelDistribution": {
    "happy": 0.0,
    "anger": 0.0,
    "sadness": 0.0,
    "surprise": 0.0,
    "contempt": 0.0,
    "disgust": 0.0,
    "neutral": 0.0,
    "fear": 0.0
  },
  "clipPrimaryLabel": "",
  "clipTrainable": true
}
```

### 2. 保留帧级特征，但训练以片段为单位

DFEW 的任务是 clip 级情绪识别。

我们后续训练也应支持：

```text
一段视频片段的多帧特征序列 -> 六维情绪分布
```

而不是：

```text
单帧特征 -> 唯一情绪
```

### 3. 固定帧采样

DFEW baseline 常见做法是从片段中采样固定数量帧。

本项目后续可以对每个批次生成：

```json
{
  "sampledFrames": 16,
  "featureSequence": []
}
```

这样训练时每个样本长度一致。

### 4. 处理没有鄙夷标签的问题

DFEW 没有 contempt。导入时应：

- contempt = 0
- contemptTrainable = false 或 unknown

不能把 DFEW 中的 disgust/fear/neutral 强行映射成 contempt。

## 对我们当前采集策略的启发

你现在采集电视剧/电影片段的方式是合理的，但需要更接近 DFEW 的组织方式：

1. 每个批次尽量是单一片段。
2. 每个批次长度控制在 10 秒到 2 分钟。
3. 每个批次记录来源备注。
4. 每个批次后续标注成情绪分布，而不是单标签。
5. 保留 frame-level 特征，但用 clip-level 标签训练。

## 对模型训练的启发

DFEW 说明动态表情识别需要时序模型。

后续模型路线：

```text
frame features
  ↓
temporal encoder
  ↓
clip emotion distribution
```

可选模型：

- TCN
- LSTM/GRU
- Transformer Encoder
- Temporal pooling

第一版可以先不做深度模型，使用统计特征：

- 每个维度平均值
- 最大值
- 方差
- 上升速度
- 峰值位置
- 高分帧比例

## DFEW 导入建议

如果后续下载 DFEW：

1. 读取每个 clip 的帧目录。
2. 读取 single_trainset/testset csv。
3. 映射标签到项目六类。
4. 若有 7 维分布向量，优先保存分布。
5. 对每个 clip 抽帧分析。
6. 不保存原始帧，只保存结构化特征和标签。
7. 保留 fold 信息，方便后续做交叉验证。

## 结论

DFEW 对本项目的意义是：

> 把数据库从“逐帧特征表”升级为“视频片段级动态情绪数据库”。

这非常符合我们当前从电视剧/电影采集数据的方向。
