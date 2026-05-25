# FERPlus 学习笔记

项目：microsoft/FERPlus

论文：Training Deep Networks for Facial Expression Recognition with Crowd-Sourced Label Distribution

## 核心结论

FERPlus 的价值不在于它是一个更大的数据集，而在于它把 FER2013 的单标签问题改造成了“多标注者分布标签”问题。

每张图片由多个标注者打标签，最终保留每个类别的投票数量。这比单一标签更接近真实情绪，因为一张脸可能同时被一些人看作开心、另一些人看作中性或鄙夷。

这和本项目的方向一致：不要把情绪压成单一类别，而应训练六维情绪强度。

## FERPlus 标签列

FERPlus 标签文件中的情绪列包括：

- neutral
- happiness
- surprise
- sadness
- anger
- disgust
- fear
- contempt
- unknown
- NF，Not a Face

本项目六类映射：

- happiness -> 开心
- anger -> 愤怒
- sadness -> 伤心
- surprise -> 吃惊
- contempt -> 鄙夷
- disgust -> 厌恶

neutral 可作为基线/中性。

fear 暂不作为目标类，但应该保留为 outside_target 或 fear_related。

unknown 和 NF 不应进入训练正样本。

## 为什么 FERPlus 适合本项目

### 1. 支持软标签

FERPlus 的标签是投票计数，可以转换成概率分布。

例如：

```json
{
  "neutral": 2,
  "happiness": 6,
  "contempt": 2
}
```

可以转换成：

```json
{
  "happy": 0.6,
  "contempt": 0.2,
  "neutral": 0.2
}
```

这比“这张图就是开心”更符合真实情况。

### 2. 适合六维情绪强度模型

本项目后续模型输出不应该是 softmax 六选一，而应该是 sigmoid 多输出或回归输出：

```json
{
  "happy": 0.6,
  "anger": 0.0,
  "sadness": 0.0,
  "surprise": 0.0,
  "contempt": 0.2,
  "disgust": 0.0
}
```

这能表达“笑中带轻蔑”“平静但有点厌恶”等混合状态。

### 3. 能辅助解决当前误判问题

我们当前规则模型容易把：

- 说话嘴角不对称误判为鄙夷
- 眼睛变窄误判为厌恶
- 中性表情误判为伤心

FERPlus 的分布标签可以帮助模型学习“模糊边界”，而不是硬分类。

## 训练目标建议

使用 FERPlus 时，推荐生成以下目标：

```json
{
  "targetLabels": {
    "happy": 0.0,
    "anger": 0.0,
    "sadness": 0.0,
    "surprise": 0.0,
    "contempt": 0.0,
    "disgust": 0.0
  },
  "neutral": 0.0,
  "unknown": 0.0,
  "nonFace": false,
  "voteTotal": 10
}
```

其中六类目标值由投票数量归一化得到。

## 样本使用规则

建议：

- NF > 0 的样本不进入训练。
- unknown 占比过高的样本不进入训练。
- fear 占比高的样本暂时进入 outside_target，不直接并入 surprise。
- neutral 高的样本作为中性样本。
- 六类目标可以同时非零。

## 数据库字段建议

```json
{
  "sourceDataset": "FERPlus",
  "sourceId": "",
  "sourceVotes": {
    "neutral": 0,
    "happiness": 0,
    "surprise": 0,
    "sadness": 0,
    "anger": 0,
    "disgust": 0,
    "fear": 0,
    "contempt": 0,
    "unknown": 0,
    "nonFace": 0
  },
  "targetLabels": {
    "happy": 0.0,
    "anger": 0.0,
    "sadness": 0.0,
    "surprise": 0.0,
    "contempt": 0.0,
    "disgust": 0.0
  },
  "quality": {
    "trainable": true,
    "uncertain": false,
    "nonFace": false
  },
  "features": {},
  "landmarks": null,
  "audio": null
}
```

## 对本项目的结论

FERPlus 是本项目后续训练的关键参考，因为它证明了一个方向：

> 表情识别不应只训练单一类别，而应学习标注者分歧形成的情绪分布。

这正好支持我们建立六类单独维度的模型。
