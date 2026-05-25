# AI Glasses Emotion Database v2 设计文档

## 目标

AI Glasses Emotion Database v2 是本项目后续长期采集、清洗、训练和部署的统一数据标准。

它的目标不是保存视频或音频文件，而是保存：

- 来源信息
- 场景信息
- 设备信息
- 片段级记录
- 帧级视觉特征
- 帧级音频特征
- AU 动作单元证据
- 微/宏表情事件
- 六维情绪强度
- valence/arousal
- 质量控制
- 训练划分

核心原则：

```text
不保存原始视频
不保存原始音频
不保存原始图片
只保存结构化特征和标签
```

## 学习来源

V2 标准吸收了以下数据集的设计：

### AffectNet

启发：

- 离散情绪标签
- valence/arousal 连续维度
- 中性、不确定、非人脸质量控制

### FERPlus

启发：

- 多标注者投票
- 软标签分布
- 不做单一硬分类

### CK+

启发：

- FACS/AU 动作单元
- 情绪不应直接从几何特征判断
- 应增加 AU evidence 中间层

### DFEW

启发：

- 视频片段级动态表情
- clip-level label
- frame sequence features

### MAFW

启发：

- 多模态
- 复合情绪
- 11 维分布
- 中文/英文描述文本
- Contempt/鄙夷动态视频样本

### RAVDESS

启发：

- audio-only
- video-only
- audio-video fusion
- emotion intensity
- genuineness

### CREMA-D

启发：

- voice-only / face-only / multimodal 三路众包标签
- agreement 质量权重
- 情绪强度等级

### FERV39k

启发：

- 多场景动态视频
- scenario/scene 层级
- 跨场景验证

### CASME II

启发：

- 微表情 onset/apex/offset
- 高帧率
- 微表情事件不是单帧分类

### SAMM Long Videos

启发：

- 长视频中的 micro/macro expression spotting
- 连续视频事件检测
- 区分微表情、宏表情、眨眼、说话口型、头动

## 数据层级

V2 数据库分为 8 层。

### 1. Source 来源层

记录数据来自哪里。

来源类型：

- self_collected：自己采集
- public_dataset：公开数据集
- research_dataset：需申请的研究数据集
- imported_feature_set：已提取好的特征集

每个来源记录：

- sourceId
- sourceName
- datasetName
- license
- citation
- notes

用途：

- 追踪版权和许可
- 区分自采数据和公开数据集
- 未来做 cross-source split

### 2. Clip / Session 片段层

一个 clip 对应：

- 一次手机/眼镜采集批次
- 一个公开数据集视频片段
- 一个屏幕采集片段
- 一个导入样本序列

clip 是训练的主要单位。

原因：

- 真实表情是动态过程。
- 影视/户外/对话都是片段级上下文。
- DFEW、MAFW、FERV39k 都采用视频片段。

### 3. Scene 场景层

记录场景信息：

- scenario
- sceneType
- sourceGenre
- sourceContext
- locationType
- lighting
- noiseLevel
- crowdLevel

原因：

- 同一种表情在不同场景强度不同。
- FERV39k 证明场景差异会明显影响识别。
- 眼镜户外测试必须保存场景。

示例：

```json
{
  "scenario": "DailyLife",
  "sceneType": "dialogue",
  "sourceGenre": "TV drama",
  "sourceContext": "family conflict",
  "locationType": "indoor",
  "lighting": "normal",
  "noiseLevel": "normal",
  "crowdLevel": "few"
}
```

### 4. Device 设备层

记录采集设备和处理设备：

- phone
- prototype_glasses
- webcam
- screen_capture
- public_dataset

关键字段：

- deviceName
- cameraFps
- audioSampleRate
- processingDevice
- captureMode

原因：

- 手机、眼镜、桌面采集的数据质量不同。
- 微表情需要高帧率，必须记录 fps。
- 后期硬件小样迭代需要可追踪。

### 5. Frame 帧级特征层

每帧记录：

- frameIndex
- timeMs
- faceDetected
- visual features
- audio features
- AU evidence
- rule/model scores
- optional landmarks

视觉特征包括：

- eyeOpen
- mouthOpen
- mouthWidth
- mouthCornerLift
- mouthAsymmetry
- upperLipRaise
- noseWrinkle
- browLeft / browRight / browCenter
- jawDrop
- headTurn
- gazeBalance

音频特征包括：

- level
- pitch
- pitchChange
- stress
- pitchMean
- pitchVariance
- energyMean
- energyVariance
- speakingRate
- pauseRatio
- spectralCentroid
- jitter
- shimmer
- voicedRatio

### 6. AU Evidence 动作单元证据层

AU evidence 是从特征到情绪之间的中间层。

支持：

- AU1
- AU2
- AU4
- AU5
- AU6
- AU9
- AU10
- AU12
- AU14
- AU15
- AU23
- AU24
- AU25
- AU26
- AU27

原因：

- CK+ 证明情绪应建立在 AU 证据上。
- 直接从几何特征跳到六类情绪容易误判。
- AU 层让模型更可解释。

示例：

```text
AU12 高 -> 开心证据
AU14 高 -> 鄙夷证据
AU9/AU10 高 -> 厌恶证据
AU1+AU2/AU5 高 -> 吃惊证据
```

### 7. Event 事件层

事件层用于微表情/宏表情 spotting。

事件类型：

- micro
- macro
- blink
- speech_mouth
- head_movement
- other_movement
- uncertain

每个事件记录：

- onsetFrame
- apexFrame
- offsetFrame
- durationMs
- auEvidence
- target labels
- eventFeatures
- spotting confidence

原因：

- CASME II 和 SAMM Long Videos 证明微表情是事件，不是单帧。
- 智能眼镜面对的是连续视频，必须先发现事件。
- 需要区分情绪事件和说话/眨眼/头动。

### 8. Labels 标签层

V2 不使用单一硬标签。

目标标签是六维强度：

```json
{
  "happy": 0.0,
  "anger": 0.0,
  "sadness": 0.0,
  "surprise": 0.0,
  "contempt": 0.0,
  "disgust": 0.0
}
```

辅助标签：

- neutral
- calm
- fear
- anxiety
- helplessness
- disappointment
- repression
- unknown

连续维度：

- valence
- arousal

人工标签支持：

- 六维目标
- 辅助标签
- 置信度
- 中文/英文描述

## 为什么不做单一标签

真实表情经常是混合的。

例如：

- 笑中带鄙夷
- 愤怒中带厌恶
- 伤心中带无助
- 吃惊中带恐惧
- 平静中带压抑

FERPlus、MAFW、CREMA-D 都证明分布标签和多标签更合理。

因此 V2 使用：

```text
六维强度 + 辅助状态 + valence/arousal
```

## 训练任务

V2 支持多个训练任务。

### 1. Visual-Only

输入：

- frame visual features
- AU evidence
- visual sequence

输出：

- 六维情绪强度
- AU evidence

### 2. Audio-Only

输入：

- audio feature sequence

输出：

- 六维情绪强度
- valence/arousal

### 3. Audio-Visual Fusion

输入：

- visual sequence
- audio sequence
- scene metadata

输出：

- 六维情绪强度
- mixed/uncertain

### 4. AU Estimation

输入：

- landmarks
- local visual features

输出：

- AU evidence

### 5. Event Spotting

输入：

- continuous frame features

输出：

- micro/macro/blink/speech_mouth/head_movement
- onset/apex/offset

### 6. Clip-Level Dynamic Emotion

输入：

- frame sequence
- audio sequence

输出：

- clip-level emotion distribution

## 训练划分

V2 支持：

- randomSplit
- crossSceneSplit
- crossSubjectSplit
- crossSourceSplit

原因：

- 随机切分只能说明同分布表现。
- 跨场景切分验证真实泛化。
- 跨主体切分验证新人的效果。
- 跨来源切分验证公开数据和自采数据差异。

## 与眼镜小样的关系

前期小样架构：

```text
眼镜/手机摄像头 + 麦克风
        ↓
手机端实时计算
        ↓
V2 结构化数据库
        ↓
清洗和训练
        ↓
回到手机端模型测试
```

第一阶段眼镜只需要采集和传输。

计算放在手机上：

- 人脸关键点
- 音频特征
- 规则分数
- 数据保存

等模型稳定后，再考虑：

- 手机端小模型
- 眼镜端轻量模型
- 手机/眼镜协同

## 采集建议

### 室内/影视采集

每批次记录：

- sceneType
- sourceGenre
- sourceContext
- audioRate
- faceRate

### 户外采集

必须记录：

- lighting
- noiseLevel
- crowdLevel
- deviceType
- cameraFps
- captureMode

### 微表情采集

必须记录：

- cameraFps
- onset/apex/offset
- eventType
- durationMs

低帧率数据不应标为严格微表情，只能标为 short_expression 或 macro/micro_candidate。

## 文件

V2 标准文件：

```text
database_v2_schema.json
docs/database_v2_design.md
```

后续采集工具、管理工具、训练工具都应逐步迁移到这个格式。

## 下一步实施

建议按以下顺序：

1. 增加 V2 导出器，把现有采集数据转换为 V2。
2. 增加户外采集模式。
3. 增加 scene/device 输入字段。
4. 增加 AU evidence 计算。
5. 增加 clip-level feature stats。
6. 增加 event detector 第一版。
7. 增加训练数据导出器。

## 结论

AI Glasses Emotion Database v2 是后续系统的基础。

它支持：

- 长期户外采集
- 手机端计算
- 眼镜小样
- 公开数据集导入
- 视觉/音频/融合训练
- 微表情事件检测
- 六维情绪强度模型

这套结构能从当前网页原型逐步扩展到真正的 AI 智能眼镜系统。
