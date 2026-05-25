# FERV39k 学习笔记

论文：FERV39k: A Large-Scale Multi-Scene Dataset for Facial Expression Recognition in Videos

项目页：https://wangyanckxx.github.io/Proj_CVPR2022_FERV39k.html

GitHub：https://github.com/wangyanckxx/FERV39k

## 核心价值

FERV39k 是一个大规模、多场景、真实应用导向的动态视频表情数据集。它对本项目非常重要，因为我们正在从电视剧、电影、短视频中采集数据，而 FERV39k 正是为解决真实视频场景中的动态表情识别问题而构建。

FERV39k 的核心启发是：

> 同一种表情在不同场景下强度、可见度和判别难度完全不同，模型必须学习“场景鲁棒性”。

例如论文中提到，Talk-Show 中强烈的 Happy 与 Official-Event 中低强度 Happy 的可区分性不同。

## 数据规模

公开资料说明：

- 38,935 个视频片段
- 从约 4,000 个视频中自动获得候选片段
- 初始标注约 86,000 个样本
- 最终筛选为 38,935 个 labeled video clips
- 覆盖 4 个场景大类
- 细分为 22 个 scenes
- 7 个经典表情类别
- 26 个 fine-grained descriptors

这说明 FERV39k 比 DFEW 更强调“场景层级”和“跨场景泛化”。

## 七类标签

FERV39k 使用七类经典表情：

- Happy
- Sad
- Surprise
- Fear
- Angry
- Disgust
- Neutral

映射到本项目六类：

- Happy -> 开心
- Sad -> 伤心
- Surprise -> 吃惊
- Angry -> 愤怒
- Disgust -> 厌恶

Neutral 保留为中性/基线。

Fear 暂不映射到 Surprise，作为 outside_target。

FERV39k 没有 Contempt/鄙夷，因此不能作为鄙夷正样本来源。

## 场景层级

FERV39k 的重点不是只有表情标签，而是：

```text
4 scenarios
  -> 22 scenes
    -> 7 basic expressions
      -> 26 fine-grained descriptors
```

项目页展示的场景例子包括：

- DailyLife
- Elegant Art
- Medicine
- School

并且论文中有跨场景实验，如 DL11k、WIS9k、SIA10k、AI9k 等子集。

对本项目的启发：

- 我们自己的采集批次应记录场景类型。
- “心理剧”“医疗”“家庭”“争吵”“采访”“综艺”等场景不应混在一个不明来源标签下。
- 同一表情在不同场景需要单独评估。

## 标注流程

FERV39k 强调三件事：

1. 多场景层级和表情类别设计
2. 候选视频片段生成
3. 可信人工标注流程

GitHub README 说明数据可申请，且需要遵守非商业研究条款。

对本项目的启发：

- 自动规则分数只能做候选筛选。
- 真正训练数据必须有可信标签或弱标签来源。
- 采集批次需要可追踪来源和场景。

## 训练和评估

FERV39k 提供多种 baseline：

- ResNet18 / ResNet50 / VGG
- CNN + LSTM
- C3D
- I3D
- 3D ResNet
- Two-stream frameworks

评估指标包括：

- WAR
- UAR

GitHub 模型结果显示，FERV39k 比常规静态表情数据更难，UAR 普遍较低。这说明：

- 真实视频表情识别比静态图片难很多。
- 仅靠单帧特征不够。
- 时序模型和场景鲁棒性非常重要。

## 对当前项目的直接影响

### 1. 批次必须有场景字段

建议给数据库增加：

```json
{
  "scene": {
    "scenario": "",
    "sceneType": "",
    "sourceGenre": "",
    "sourceContext": ""
  }
}
```

例如：

```json
{
  "scenario": "DailyLife",
  "sceneType": "dialogue",
  "sourceGenre": "TV drama",
  "sourceContext": "family conflict"
}
```

### 2. 训练时要做跨场景验证

不能只随机切分训练集/测试集。

更合理：

- 训练：家庭/综艺/电影对白
- 测试：医疗/学校/正式场景

这样可以知道模型是否真的能泛化。

### 3. 需要片段级训练

FERV39k 是视频片段级数据，说明后续训练应采用：

```text
frame features sequence -> clip emotion label
```

而不是：

```text
single frame -> expression label
```

### 4. 场景会影响分数阈值

同样的 happy，在 talk-show 和 official event 中表现强度不同。

本项目后续应支持：

- global threshold
- scene-aware threshold
- person/baseline-aware threshold

## 与已有数据集的关系

### DFEW

DFEW 也是电影动态表情数据集，但 FERV39k 更大、更重视场景层级。

### MAFW

MAFW 支持多模态和复合情绪，且包含 Contempt。FERV39k 更强在场景规模和跨场景分析。

### RAVDESS / CREMA-D

RAVDESS 和 CREMA-D 是演员情绪与音频/视频多模态，FERV39k 更接近真实互联网/影视场景。

## 使用限制

GitHub README 中的 Terms & Conditions 表示：

- 仅限非商业研究目的
- 不得复制、出售、交易、转售或商业利用数据
- 不得进一步发布或分发数据
- 下载需要申请

对本项目的影响：

- 不应把原始视频放进项目或公开站点。
- 即使下载数据，也应只在本地提取结构化特征。
- 商业化前必须重新评估许可。

## 导入建议

如果后续获得 FERV39k：

1. 读取 clip 标签和场景层级。
2. 映射七类表情到本项目六类。
3. Neutral 保留为基线。
4. Fear 保留为 outside_target。
5. Contempt 不可由 FERV39k 训练。
6. 每个 clip 提取帧级视觉特征。
7. 生成 clip 级特征统计和序列。
8. 保留 scenario、scene、split。
9. 不保存原始视频，只保存结构化特征。

## 结论

FERV39k 对本项目的意义是：

> 把我们的数据库从“动态表情片段”进一步升级为“多场景动态表情数据库”。

它提醒我们：未来训练模型必须考虑场景差异，否则模型在真实眼镜场景中会不稳定。
