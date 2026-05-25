const jsonFile = document.querySelector("#jsonFile");
const statusEl = document.querySelector("#status");
const totalFramesEl = document.querySelector("#totalFrames");
const faceFramesEl = document.querySelector("#faceFrames");
const faceRateEl = document.querySelector("#faceRate");
const qualityLevelEl = document.querySelector("#qualityLevel");
const emotionStatsEl = document.querySelector("#emotionStats");
const warningsEl = document.querySelector("#warnings");

const emotions = [
  { key: "happy", label: "开心", color: "var(--happy)" },
  { key: "anger", label: "愤怒", color: "var(--anger)" },
  { key: "sadness", label: "伤心", color: "var(--sadness)" },
  { key: "surprise", label: "吃惊", color: "var(--surprise)" },
  { key: "contempt", label: "鄙夷", color: "var(--contempt)" },
  { key: "disgust", label: "厌恶", color: "var(--disgust)" },
];

jsonFile.addEventListener("change", inspectFile);
renderEmptyStats();

async function inspectFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    const text = await file.text();
    const payload = parseJson(text);
    const rows = normalizeRows(payload);
    if (!rows.length) {
      throw new Error("没有找到可读取的帧数据。请确认选择的是视频分析工具导出的 JSON 文件。");
    }

    const report = buildReport(rows);
    renderReport(report);
    statusEl.textContent = `已读取：${file.name}`;
  } catch (error) {
    console.error(error);
    statusEl.textContent = `读取失败：${error.message || error}`;
  }
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error("JSON 格式无效，文件可能没有完整导出或被其它软件改写。");
  }
}

function normalizeRows(payload) {
  if (Array.isArray(payload)) {
    return payload.map((row, index) => normalizeRow(row, index));
  }

  if (Array.isArray(payload.rows)) {
    return payload.rows.map((row, index) => normalizeRow(row, index));
  }

  if (Array.isArray(payload.frames)) {
    return payload.frames.map((row, index) => normalizeRow(row, index));
  }

  if (Array.isArray(payload.data)) {
    return payload.data.map((row, index) => normalizeRow(row, index));
  }

  return [];
}

function normalizeRow(row, index) {
  const scores = row.scores || {
    happy: row.happy,
    anger: row.anger,
    sadness: row.sadness,
    surprise: row.surprise,
    contempt: row.contempt,
    disgust: row.disgust,
  };

  return {
    ...row,
    frameIndex: row.frameIndex ?? index,
    time: Number(row.time ?? row.timestamp ?? 0),
    faceDetected: Boolean(row.faceDetected ?? row.landmarks ?? row.features),
    scores: {
      happy: Number(scores.happy || 0),
      anger: Number(scores.anger || 0),
      sadness: Number(scores.sadness || 0),
      surprise: Number(scores.surprise || 0),
      contempt: Number(scores.contempt || 0),
      disgust: Number(scores.disgust || 0),
    },
  };
}

function buildReport(rows) {
  const totalFrames = rows.length;
  const faceRows = rows.filter((row) => row.faceDetected);
  const faceFrames = faceRows.length;
  const faceRate = faceFrames / Math.max(1, totalFrames);
  const stats = {};

  for (const emotion of emotions) {
    const values = faceRows.map((row) => Number(row.scores?.[emotion.key] || 0));
    const mean = average(values);
    const max = Math.max(0, ...values);
    const peakRow = faceRows.find((row) => Number(row.scores?.[emotion.key] || 0) === max);
    const activeFrames = values.filter((value) => value >= 35).length;

    stats[emotion.key] = {
      ...emotion,
      average: mean,
      max,
      peakTime: peakRow ? Number(peakRow.time || 0) : 0,
      activeRate: activeFrames / Math.max(1, values.length),
    };
  }

  const warnings = buildWarnings({ totalFrames, faceFrames, faceRate, stats });
  const quality = getQuality(faceRate, totalFrames, warnings.length);

  return {
    totalFrames,
    faceFrames,
    faceRate,
    stats,
    warnings,
    quality,
  };
}

function buildWarnings(report) {
  const warnings = [];

  if (report.totalFrames < 30) {
    warnings.push("总帧数偏少。建议每段视频至少 5 秒，10 fps 采样约 50 帧以上。");
  }

  if (report.faceRate < 0.7) {
    warnings.push("人脸检测率偏低。可能存在遮挡、侧脸、画面太暗或人物太小。");
  }

  const maxValues = Object.values(report.stats).map((item) => item.max);
  if (Math.max(...maxValues) < 25) {
    warnings.push("六类分数峰值都偏低。视频中的表情变化可能不明显，或基线阶段包含了表情变化。");
  }

  const dominant = Object.values(report.stats).filter((item) => item.activeRate > 0.65);
  if (dominant.length >= 2) {
    warnings.push("多个表情长时间处于高分。可能是规则模型混淆，建议后续加入人工标签或更短视频片段。");
  }

  const contempt = report.stats.contempt;
  if (contempt?.max > 55 && contempt.activeRate > 0.5) {
    warnings.push("鄙夷分数持续偏高。请检查是否是头部歪斜或侧脸造成的嘴角不对称。");
  }

  if (!warnings.length) {
    warnings.push("基础质量正常，可以进入后续整理或人工标注流程。");
  }

  return warnings;
}

function getQuality(faceRate, totalFrames, warningCount) {
  if (faceRate >= 0.9 && totalFrames >= 50 && warningCount <= 1) return "可用";
  if (faceRate >= 0.75 && totalFrames >= 30) return "需复核";
  return "不建议";
}

function renderReport(report) {
  totalFramesEl.textContent = report.totalFrames;
  faceFramesEl.textContent = report.faceFrames;
  faceRateEl.textContent = `${Math.round(report.faceRate * 100)}%`;
  qualityLevelEl.textContent = report.quality;

  emotionStatsEl.innerHTML = "";
  for (const emotion of emotions) {
    const stat = report.stats[emotion.key];
    emotionStatsEl.append(renderStatCard(stat));
  }

  warningsEl.innerHTML = "";
  for (const warning of report.warnings) {
    const item = document.createElement("li");
    item.textContent = warning;
    warningsEl.append(item);
  }
}

function renderStatCard(stat) {
  const card = document.createElement("article");
  card.className = "stat-card";
  card.style.setProperty("--emotion-color", stat.color);
  card.innerHTML = `
    <h3>${stat.label}</h3>
    <div class="stat-grid">
      <div class="stat-row">
        <span>平均</span>
        <strong>${Math.round(stat.average)}</strong>
      </div>
      <div class="stat-row">
        <span>最高</span>
        <strong>${Math.round(stat.max)}</strong>
      </div>
      <div class="stat-row">
        <span>峰值时间</span>
        <strong>${stat.peakTime.toFixed(2)}s</strong>
      </div>
    </div>
    <div class="bar" style="--bar-width: ${Math.round(stat.max)}%">
      <span></span>
    </div>
  `;
  return card;
}

function renderEmptyStats() {
  emotionStatsEl.innerHTML = "";
  for (const emotion of emotions) {
    emotionStatsEl.append(
      renderStatCard({
        ...emotion,
        average: 0,
        max: 0,
        peakTime: 0,
      }),
    );
  }
  warningsEl.innerHTML = "<li>选择 JSON 文件后生成质量提示。</li>";
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
