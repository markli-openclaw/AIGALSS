# CK+ 学习笔记

论文：The Extended Cohn-Kanade Dataset (CK+): A complete dataset for action unit and emotion-specified expression

## 核心价值

CK+ 是表情识别领域非常经典的数据集。它对本项目最重要的价值不是数据量，而是它把情绪标签和 FACS 动作单元联系起来。

这正好补足我们当前项目的一个关键缺口：

- AffectNet 提供大规模真实场景标签和 valence/arousal。
- FERPlus 提供多标注者软标签分布。
- CK+ 提供动作单元 AU 与情绪类别的明确规则映射。

因此 CK+ 更适合用于校准“规则”和“特征解释”，而不是作为唯一训练数据。

## 数据结构

CK+ 是从原始 Cohn-Kanade 数据库扩展而来。

论文描述 CK+ 增加到：

- 593 个 posed sequences
- 123 个 subjects
- 每个序列从 neutral onset 到 peak expression
- peak frame 提供 FACS AU 标注
- 327 个序列满足七类离散情绪标准
- 额外包含非摆拍笑容序列

对本项目的启发：

- 采集数据应记录从中性到峰值的时间过程。
- 不能只看单帧，应该保留时间窗口。
- 训练时应区分 neutral baseline 和 peak expression。

## 七类情绪

CK+ 使用七类主要情绪：

- Angry
- Contempt
- Disgust
- Fear
- Happy
- Sadness
- Surprise

本项目当前六类映射：

- Angry -> 愤怒
- Contempt -> 鄙夷
- Disgust -> 厌恶
- Happy -> 开心
- Sadness -> 伤心
- Surprise -> 吃惊

Fear 暂不进入本项目主目标，但应保留为 outside_target，后续用于区分“吃惊”和“惊恐”。

## CK+ 的 FACS 情绪规则

CK+ 论文中给出了情绪与 AU 的规则。对本项目非常重要。

### 愤怒 Anger

规则：

- AU23 和 AU24 必须同时存在

项目含义：

- 愤怒不能只靠眉毛压低判断。
- 嘴唇压紧、嘴唇紧张是强证据。
- 当前规则可增加 mouthPress / lipTightener 类特征。

### 厌恶 Disgust

规则：

- AU9 或 AU10 必须存在

项目含义：

- 厌恶核心是皱鼻和上唇抬起。
- 不能只靠眼睛变窄或嘴角变化判断厌恶。

### 开心 Happy

规则：

- AU12 必须存在

项目含义：

- 开心核心是嘴角拉起。
- 真实开心通常还伴随 AU6，眼周收缩/脸颊上扬。
- 需要区分礼貌笑、真实笑、冷笑、苦笑。

### 伤心 Sadness

规则：

- AU1+4+15 或 AU11 必须存在
- 例外：AU6+15

项目含义：

- 伤心不能只靠嘴角下压。
- 需要眉内上扬、眉压低、嘴角下压组合。

### 吃惊 Surprise

规则：

- AU1+2 或 AU5 必须存在
- AU5 强度不能过强

项目含义：

- 吃惊不是简单张嘴。
- 眉毛上扬、眼睁大是关键。
- 若出现 AU4 或明显负面纹理，可能更接近恐惧/焦虑，而不是吃惊。

### 鄙夷 Contempt

规则：

- AU14 必须存在，可单侧或双侧

项目含义：

- 鄙夷核心是 dimpler / 单侧嘴角区域变化。
- 当前系统容易把说话嘴角不对称误判为鄙夷，后续要用 AU14 专门建模。

## 重要方法启发

### 1. 使用 baseline subtraction

CK+ 的序列从 neutral 到 peak expression，基线很重要。

项目当前实时测试中已经有个人基线，这是正确方向。

后续应进一步保存：

- baselineFeatures
- currentFeatures
- deltaFeatures
- peakFeatures

### 2. 区分形状和纹理

CK+ 基线系统同时使用：

- SPTS：相似归一化形状特征
- CAPP：规范化外观/纹理特征

论文指出：

- 眉毛等形状变化适合用 shape。
- 鼻皱、脸部纹理等适合用 appearance。
- 鄙夷、伤心、恐惧等微妙情绪需要 shape + appearance 融合。

项目当前主要使用 MediaPipe 几何点，属于 shape 特征。后续要提高厌恶、鄙夷、伤心，需要增加局部纹理特征。

### 3. 不要直接比较不同模型原始分数

CK+ 论文指出，不同 SVM 的分数不能直接比较，需要校准到同一概率域。

项目当前六类规则分数虽然都在 0-100，但本质不是严格概率。后续模型训练时需要：

- sigmoid 输出
- 概率校准
- 或按每个维度单独阈值

### 4. 鄙夷很容易混淆

论文中提到 contempt 是很微妙的表情，单独形状或外观效果都弱，融合后明显改善。

这直接解释了我们当前项目里“鄙夷分数容易偏高”的问题。

后续策略：

- 不用单一嘴角不对称直接判断鄙夷。
- 必须区分说话导致的不对称、侧脸导致的不对称、真实 AU14。
- 增加时间稳定性要求。

## 对当前项目的设计调整

### 1. 增加 AU 层

我们不应直接从几何特征跳到六类情绪。

更合理的结构：

```text
MediaPipe 468 点 / 音频特征
        ↓
AU 候选特征
        ↓
六类情绪强度
        ↓
valence / arousal / 不确定性
```

### 2. 数据库新增字段

建议后续每条样本增加：

```json
{
  "auEvidence": {
    "AU1": 0,
    "AU2": 0,
    "AU4": 0,
    "AU5": 0,
    "AU6": 0,
    "AU9": 0,
    "AU10": 0,
    "AU12": 0,
    "AU14": 0,
    "AU15": 0,
    "AU23": 0,
    "AU24": 0,
    "AU25": 0,
    "AU26": 0,
    "AU27": 0
  }
}
```

### 3. 训练任务拆分

建议训练顺序：

1. 先训练 AU 候选检测。
2. 再训练六类情绪强度。
3. 最后训练融合模型。

### 4. 对本项目六类的 CK+ 规则

```json
{
  "happy": ["AU12", "AU6 optional"],
  "anger": ["AU23", "AU24", "AU4 optional"],
  "sadness": ["AU1", "AU4", "AU15", "AU11 optional"],
  "surprise": ["AU1", "AU2", "AU5", "AU25 optional", "AU26 optional"],
  "contempt": ["AU14"],
  "disgust": ["AU9", "AU10"]
}
```

## 对我们现有规则模型的影响

当前规则应该按 CK+ 调整：

- 开心：继续强调嘴角上扬，但要加入眼周 AU6 证据。
- 愤怒：不能只靠眉压低，应加入嘴唇压紧。
- 伤心：需要眉部组合 + 嘴角下压。
- 吃惊：需要眼睁大 + 眉上扬，张嘴只是辅助。
- 鄙夷：只用嘴角不对称不够，需要 AU14 证据和时间稳定性。
- 厌恶：必须以皱鼻/上唇抬起为核心，不应由眼睛变窄主导。

## 结论

CK+ 让本项目从“直接六类评分”进一步升级为：

> 先识别动作单元证据，再输出六维情绪强度。

它是后续建立可解释模型的关键参考。
