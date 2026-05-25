# MAFW 学习笔记

项目：MAFW

论文：MAFW: A Large-scale, Multi-modal, Compound Affective Database for Dynamic Facial Expression Recognition in the Wild

官网：https://mafw-database.github.io/MAFW/

## 核心价值

MAFW 是目前最贴近本项目长期目标的数据集之一。它同时具备：

- 动态视频片段
- 音频
- 复合情绪
- 单标签与多标签
- 11 维表情分布向量
- 中文/英文情绪描述文本
- 自动标注的人脸框、68 点 landmarks、性别

这比单帧图片数据集更适合本项目，因为我们的目标不是只识别一张脸上的一个表情，而是理解一段互动中的多模态情绪变化。

## 数据规模和来源

官网说明：

- 10,045 个 video clips
- 来源包括 movies、TV dramas、short videos
- 覆盖中国、日本、韩国、欧洲、美国、印度等地区
- 主题包括综艺、家庭、科幻、悬疑、爱情、喜剧、采访等
- 每个 clip 由 11 个训练良好的标注者独立标注 11 次

对本项目的启发：

- 数据来源要跨国家、题材、场景。
- 电视剧/电影/短视频都可以作为情绪变化来源，但要注意版权和许可。
- 单一场景采集会导致模型偏置。

## 标注体系

MAFW 提供三类标注：

1. Single expression label
2. Multiple expression label
3. Bilingual emotional descriptive text

同时提供：

- single-expression set：11 类单一情绪
- multiple-expression set：32 类复合情绪
- 11-dimensional expression distribution vector

这直接支持我们的判断：

> 表情不应该被压成单一标签，而应该保留分布、多标签和描述文本。

## MAFW 的 11 类单一情绪

官网样例中展示的单一情绪包括：

- Anger
- Disgust
- Fear
- Happiness
- Sadness
- Surprise
- Contempt
- Anxiety
- Helplessness
- Disappointment
- Neutral

本项目六类映射：

- Happiness -> 开心
- Anger -> 愤怒
- Sadness -> 伤心
- Surprise -> 吃惊
- Contempt -> 鄙夷
- Disgust -> 厌恶

其他类建议保留：

- Neutral -> 中性/基线
- Fear -> outside_target，后续可扩展
- Anxiety -> 辅助状态，不直接映射六类
- Helplessness -> 可能和 sadness 混合，但不应直接硬映射
- Disappointment -> 可能和 sadness/contempt/disgust 混合，但不应硬映射

## 为什么 MAFW 特别重要

### 1. 它包含鄙夷 Contempt

DFEW、FERV39k 等动态视频数据集通常没有 Contempt。MAFW 有 Contempt 样例，如 “dismissive laugh / curl of the lips”。

这对本项目非常重要，因为当前系统最容易误判的类别之一就是鄙夷。

### 2. 它支持复合情绪

官网样例中有多标签组合，例如：

- Anger + Disgust
- Fear + Sadness
- Fear + Sadness + Anxiety
- Anger + Disgust + Contempt

这说明真实视频情绪天然是混合的。

本项目训练目标应继续坚持：

```text
六维情绪强度，而不是六选一分类。
```

### 3. 它有中文/英文描述文本

官网样例对每个片段提供自然语言描述，例如描述眉头紧蹙、嘴角下拉、嘴巴张开、撇嘴等。

这对本项目后续非常有价值：

- 可以用描述文本辅助构建 AU 规则。
- 可以从中文描述里抽取动作词。
- 可以构建“表情解释”能力。

### 4. 它是多模态

MAFW 明确支持 multi-modal benchmark。

这和我们现在加入音频采集一致。后续训练可以把：

- 视觉帧特征
- 音频特征
- 文本描述

融合成统一情绪表示。

## 使用限制

官网 Terms & Conditions 明确：

- 数据库仅限 non-commercial research purposes。
- 不得复制、出售、转售或商业利用 clips 或 derived data。
- 不得进一步发布或分发数据库内容。
- 访问需要填写 EULA 并按流程申请。

对本项目的影响：

- MAFW 原始媒体不能放进本项目或公开分发。
- 若获得访问权限，也应只在本地提取结构化特征。
- 不能把原始 clips、frames 或衍生媒体文件上传到公共网站。
- 导出的特征数据也要注意 derived data 限制，商业化前必须重新评估许可。

## 预处理流程

官网 FAQ 说明，如果没有 frame data，可以从 clips 提取帧，并执行：

1. Extract frame pictures from video clips
2. Face detection and landmark extraction
3. Face alignment and resizing
4. 对齐到 224x224 face frames

官网也提到自动标注包括：

- 68 facial landmarks
- bounding boxes of face regions
- gender

对本项目的启发：

- 我们目前用 MediaPipe 468 点，可作为更细粒度 landmark。
- 但为了兼容外部数据集，可以保留 68 点兼容字段。
- 未来导入器应支持 bounding box、landmark、gender 等元数据。

## 对本项目数据库的调整

### 1. 支持 11 维来源分布

建议增加：

```json
{
  "sourceDistribution11": {
    "anger": 0,
    "disgust": 0,
    "fear": 0,
    "happiness": 0,
    "sadness": 0,
    "surprise": 0,
    "contempt": 0,
    "anxiety": 0,
    "helplessness": 0,
    "disappointment": 0,
    "neutral": 0
  }
}
```

### 2. 支持多标签和描述文本

建议增加：

```json
{
  "sourceSingleLabel": "",
  "sourceMultiLabels": [],
  "description": {
    "zh": "",
    "en": ""
  }
}
```

### 3. 支持六维目标标签

MAFW 映射到本项目：

```json
{
  "targetLabels": {
    "happy": 0,
    "anger": 0,
    "sadness": 0,
    "surprise": 0,
    "contempt": 0,
    "disgust": 0
  }
}
```

### 4. 支持片段级动态特征

MAFW 是 clip 级数据。后续训练应继续采用：

```text
clip/session -> frame sequence -> clip-level emotion distribution
```

## 与前几个数据集的关系

### AffectNet

大规模静态图片 + valence/arousal。

### FERPlus

静态图片 + 多标注者投票分布。

### CK+

FACS/AU 标准规则。

### DFEW

电影动态表情视频，但没有 Contempt。

### MAFW

多模态 + 复合情绪 + Contempt + 中文/英文描述，是后续多维动态模型的关键参考。

## 对当前采集工作的启发

你现在采集电视剧/电影数据时，建议向 MAFW 靠拢：

1. 每批次是一个 clip。
2. 每批次备注写清楚场景和主要情绪。
3. 同一批次允许多个情绪共存。
4. 不要强行单标签。
5. 后续人工整理时可以写中文描述文本，例如“皱眉，抿嘴，语气急促”。
6. 继续保留音频特征。

## 模型方向

MAFW 支持四个 benchmark：

- uni-modal single expression classification
- multi-modal single expression classification
- uni-modal compound expression classification
- multi-modal compound expression classification

本项目最终更接近：

```text
multi-modal compound expression recognition
```

也就是：

```text
视频视觉特征 + 声音特征 + 片段上下文
  -> 六维情绪强度 + 中性/混合/不确定
```

## 结论

MAFW 对本项目的意义最大：

> 它证明真实视频情绪应该按多模态、复合情绪、分布标签、描述文本来组织。

后续数据库设计应以 MAFW 为主要参考之一。
