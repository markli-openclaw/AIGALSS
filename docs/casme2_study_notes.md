# CASME II 学习笔记

论文：CASME II: An Improved Spontaneous Micro-Expression Database and the Baseline Evaluation

DOI：10.1371/journal.pone.0086041

## 核心价值

CASME II 是一个自发微表情数据库。它对本项目非常关键，因为我们的眼镜目标之一是捕捉细微面部变化，而不是只识别明显表情。

CASME II 的核心启发是：

> 微表情识别必须关注 onset、apex、offset 的短时变化，而不是单帧静态表情。

## 数据规模

论文说明：

- 247 个自发微表情样本
- 26 名被试
- 拍摄帧率 200 fps
- 图像分辨率约 640x480
- 面部区域约 280x340
- 微表情持续时间不超过 500ms
- 标注 onset、apex、offset
- 提供 AU 编码和情绪类别

这说明微表情比普通视频表情对帧率要求高很多。

本项目当前手机浏览器通常只有 30fps 左右，只能捕捉较明显的短时变化，不能等同于严格微表情采集。

## 情绪类别

CASME II 的情绪类别包括：

- Happiness
- Disgust
- Repression
- Surprise
- Others

部分资料还会在分析时合并或重新划分。

映射到本项目：

- Happiness -> 开心
- Disgust -> 厌恶
- Surprise -> 吃惊

Repression 不直接映射六类。它更像“压抑/抑制反应”，可作为辅助心理状态。

Others 不进入训练正样本。

CASME II 不适合作为愤怒、伤心、鄙夷的主要来源。

## AU 标注

CASME II 提供 FACS AU 标注，这对本项目特别重要。

微表情本身很短，直接判断“开心/厌恶”容易不稳定。更合理的是：

```text
短时几何变化
  -> AU 瞬时证据
  -> 情绪维度变化
```

这和 CK+ 给我们的 AU 中间层设计一致。

## Onset / Apex / Offset

CASME II 标注：

- onset：微表情开始帧
- apex：强度最高帧
- offset：恢复结束帧

对本项目数据库的启发：

每个短时事件应保存：

```json
{
  "eventOnset": 0,
  "eventApex": 0,
  "eventOffset": 0,
  "durationMs": 0,
  "peakDelta": {},
  "auEvidence": {}
}
```

当前我们逐帧保存特征，但还没有事件检测。后续需要增加“微事件检测器”。

## 帧率要求

CASME II 使用 200fps。

这说明：

- 手机 30fps 原型只能作为普通表情/短时表情实验。
- 真正微表情硬件后续需要高帧率摄像头。
- 眼镜硬件设计时应优先考虑 60fps 以上，理想 120fps 或更高。

## 对当前项目的影响

### 1. 建立微事件层

当前数据库是：

```text
frame -> features -> scores
```

后续应增加：

```text
frames -> short event -> AU evidence -> emotion delta
```

### 2. 保存时间窗口统计

微表情需要统计短时间窗口：

- 100ms
- 250ms
- 500ms
- 1000ms

每个窗口保存：

- 最大变化
- 平均变化
- 变化速度
- 峰值位置
- 恢复速度

### 3. 不把 Repression 硬映射到六类

Repression/压抑是一个重要心理状态，但不等同于开心、愤怒、伤心、吃惊、鄙夷、厌恶。

后续可作为辅助状态：

```json
{
  "repression": 0.0
}
```

### 4. 提高厌恶和吃惊的短时识别

CASME II 对 Disgust 和 Surprise 有帮助。

它适合校准：

- 皱鼻/上唇抬起的短时变化
- 眼睁大/眉上扬的短时变化
- apex 帧的特征峰值

## 与其他数据集的关系

### CK+

CK+ 是明显表情 + AU 规则。

CASME II 是微表情 + AU + onset/apex/offset。

二者结合可以让项目同时理解：

- 明显表情
- 短时微变化

### MAFW / DFEW / FERV39k

这些是动态视频普通表情，适合电视剧/电影场景。

CASME II 更适合高帧率微表情硬件阶段。

## 导入建议

如果后续下载 CASME II：

1. 读取每个样本的 onset、apex、offset。
2. 读取 AU 标注和情绪类别。
3. 映射 Happiness/Disgust/Surprise 到本项目六类。
4. Repression 保留为辅助状态。
5. Others 不作为正样本。
6. 提取 onset-apex-offset 的特征差分。
7. 保存 event-level 记录，而不是只保存 frame-level 记录。
8. 不保存原始视频帧，只保存结构化特征和事件标签。

## 结论

CASME II 对本项目的意义是：

> 让系统从普通动态表情识别，进一步走向短时微表情事件识别。

它提醒我们：微表情不是单帧分类任务，而是高帧率、短窗口、onset-apex-offset 的事件检测任务。
