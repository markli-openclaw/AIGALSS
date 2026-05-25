# SAMM Long Videos 学习笔记

论文：SAMM Long Videos: A Spontaneous Facial Micro- and Macro-Expressions Dataset

arXiv：1911.01519v2

## 核心价值

SAMM Long Videos 是一个自发微表情和宏表情长视频数据集。它对本项目非常重要，因为它把微表情从“短裁剪片段分类”扩展到了更真实的任务：

> 在长视频中自动发现微表情和宏表情发生的时间区间。

这与智能眼镜的实际目标非常接近。眼镜看到的是连续场景，不会提前告诉你“这里有一个表情片段”。所以系统必须先做 spotting，再做识别。

## 数据规模

论文摘要说明：

- 147 个 long videos
- 343 个 macro-expressions
- 159 个 micro-expressions
- FACS-coded
- 有详细 Action Units
- 使用 OpenFace 进行预处理，包括人脸对齐和 AU 检测

与 CASME II 相比，SAMM Long Videos 更接近连续真实观察场景。

## 与原始 SAMM 的关系

原始 SAMM 是一个微表情数据集，发布于 2016 左右。

SAMM Long Videos 是扩展版本，重点从短片段识别转向：

- 长视频
- 微表情 spotting
- 宏表情 spotting
- 连续视频中的表情区间定位

## 标注结构

公开资料和 MEGC 相关说明中，SAMM Long Videos 的 ground truth 通常包含：

- subject
- filename
- video code
- onset frame
- apex frame
- offset frame
- duration
- expression type
- Action Units
- notes

Expression type 包括：

- Micro
- Macro

这对本项目非常重要，因为我们需要区分：

```text
短时微表情事件
vs
明显宏表情事件
vs
普通说话口型/眨眼等非情绪动作
```

## Micro / Macro 区分

SAMM Long Videos 同时标注 micro 和 macro。

对本项目的启发：

- 不能把所有面部变化都当成同一种“表情”。
- 应该增加 eventType 字段。

建议：

```json
{
  "eventType": "micro | macro | blink | speech_mouth | other_movement"
}
```

这能避免把说话口型、眨眼、头动误当成情绪。

## Onset / Apex / Offset

和 CASME II 一样，SAMM Long Videos 关注：

- onset
- apex
- offset

但不同的是，SAMM Long Videos 是在长视频中定位这些事件。

因此本项目后续需要两层任务：

```text
spotting: 找出事件时间段
recognition: 判断事件类型和情绪维度
```

## AU 的重要性

论文说明 SAMM Long Videos 是 FACS-coded，包含详细 AUs。

这再次证明我们之前的路线正确：

```text
468 点/音频特征
  -> AU evidence
  -> 六维情绪强度
```

SAMM Long Videos 特别适合训练：

- AU 短时变化
- 微/宏表情区间检测
- 表情事件持续时间建模

## OpenFace 预处理

论文说明作者使用 OpenFace 进行预处理，包括：

- face alignment
- facial AU detection

对本项目的启发：

- MediaPipe 468 点可以作为实时端特征。
- 但离线训练和数据集处理阶段，可以考虑加入 OpenFace 或同类 AU 工具。
- 后续数据库应保留 auEvidence，而不是只保存 landmark 几何值。

## 与 CASME II 的关系

CASME II：

- 短裁剪微表情样本
- 247 个微表情
- 200fps
- onset/apex/offset
- 适合微表情识别

SAMM Long Videos：

- 147 个长视频
- 343 个宏表情
- 159 个微表情
- 适合长视频 spotting

两者结合：

- CASME II 用于微表情事件内部结构学习。
- SAMM Long Videos 用于连续视频中发现事件。

## 与本项目采集数据的关系

你现在采集电视剧/电影数据，本质上也是长视频/片段视频。

但我们目前只按固定 fps 保存帧级特征，还没有事件层。

SAMM Long Videos 提醒我们，下一步数据库应从：

```text
frame rows
```

升级为：

```text
sessions/clips
  -> frame rows
  -> detected events
```

其中 detected events 可以包括：

- macro expression
- micro expression
- speech mouth movement
- blink
- head movement
- uncertain movement

## 对智能眼镜的意义

真实眼镜场景中，系统不能依赖人工裁剪好的片段。

它必须：

1. 连续观察。
2. 检测短时变化。
3. 判断是不是情绪事件。
4. 区分微表情和普通动作。
5. 在事件结束后输出可能状态。

因此 SAMM Long Videos 是比单帧数据集更接近最终产品形态的数据参考。

## 数据库字段建议

```json
{
  "eventId": "",
  "sessionId": "",
  "eventType": "micro",
  "onsetFrame": 0,
  "apexFrame": 0,
  "offsetFrame": 0,
  "durationFrames": 0,
  "durationMs": 0,
  "auLabels": [],
  "targetLabels": {
    "happy": 0,
    "anger": 0,
    "sadness": 0,
    "surprise": 0,
    "contempt": 0,
    "disgust": 0
  },
  "eventFeatures": {
    "onsetFeatures": {},
    "apexFeatures": {},
    "offsetFeatures": {},
    "deltaOnsetToApex": {},
    "deltaApexToOffset": {},
    "velocity": {},
    "windowStats": {}
  },
  "quality": {
    "trainable": true,
    "hasAuLabels": true,
    "spottingConfidence": 0
  }
}
```

## 训练任务建议

SAMM Long Videos 对应两个训练任务：

### 1. Spotting

输入连续帧特征，输出每一帧是否处于：

- background
- micro expression
- macro expression
- blink
- other movement

### 2. Recognition

对检测出的事件，输出：

- AU evidence
- 六维情绪强度
- event type
- confidence

## 对当前系统的下一步启发

我们应该增加一个“事件检测器”：

1. 从连续帧中计算特征变化速度。
2. 检测超过阈值的短时变化区间。
3. 找出 onset、apex、offset。
4. 标记事件类型。
5. 保存到数据库。

第一版可以不用深度学习，先用规则：

- mouthCornerLift delta
- browChange delta
- eyeOpen delta
- mouthOpen delta
- headTurn delta
- audioStress delta
- duration threshold

## 结论

SAMM Long Videos 对本项目的意义是：

> 让系统从“分析已知片段”升级为“在连续视频中发现表情事件”。

这是智能眼镜真正需要的能力。
