const loadLocal = document.querySelector("#loadLocal");
const jsonFiles = document.querySelector("#jsonFiles");
const exportLabeledJson = document.querySelector("#exportLabeledJson");
const exportLabels = document.querySelector("#exportLabels");
const statusEl = document.querySelector("#status");
const totalRowsEl = document.querySelector("#totalRows");
const sessionCountEl = document.querySelector("#sessionCount");
const labeledCountEl = document.querySelector("#labeledCount");
const selectedCountEl = document.querySelector("#selectedCount");
const sessionListEl = document.querySelector("#sessionList");
const selectedTitle = document.querySelector("#selectedTitle");
const qualityBadge = document.querySelector("#qualityBadge");
const selectedFaceRate = document.querySelector("#selectedFaceRate");
const selectedAudioRate = document.querySelector("#selectedAudioRate");
const selectedQuality = document.querySelector("#selectedQuality");
const selectedMeta = document.querySelector("#selectedMeta");
const emotionStatsEl = document.querySelector("#emotionStats");
const labelForm = document.querySelector("#labelForm");
const humanLabel = document.querySelector("#humanLabel");
const labelConfidence = document.querySelector("#labelConfidence");
const labelNote = document.querySelector("#labelNote");
const clearLabel = document.querySelector("#clearLabel");
const showUnlabeled = document.querySelector("#showUnlabeled");

const emotions = [
  { key: "happy", label: "开心", color: "var(--happy)" },
  { key: "anger", label: "愤怒", color: "var(--anger)" },
  { key: "sadness", label: "伤心", color: "var(--sadness)" },
  { key: "surprise", label: "吃惊", color: "var(--surprise)" },
  { key: "contempt", label: "鄙夷", color: "var(--contempt)" },
  { key: "disgust", label: "厌恶", color: "var(--disgust)" },
];

let allRows = [];
let sessions = [];
let selectedSessionId = "";
let labels = loadSavedLabels();
let onlyUnlabeled = false;

loadLocal.addEventListener("click", loadLocalDb);
jsonFiles.addEventListener("change", importJsonFiles);
exportLabeledJson.addEventListener("click", exportLabeledData);
exportLabels.addEventListener("click", exportLabelTable);
showUnlabeled.addEventListener("click", () => {
  onlyUnlabeled = !onlyUnlabeled;
  showUnlabeled.textContent = onlyUnlabeled ? "显示全部" : "只看未标";
  renderSessions();
});
labelForm.addEventListener("submit", saveCurrentLabel);
clearLabel.addEventListener("click", clearCurrentLabel);

render();

async function loadLocalDb() {
  try {
    const db = await openDb();
    allRows = normalizeRows(await getAllRows(db));
    rebuildSessions();
    render();
    statusEl.textContent = `已读取本地数据库：${allRows.length} 条。`;
  } catch (error) {
    console.error(error);
    statusEl.textContent = `读取本地数据库失败：${error.message || error}`;
  }
}

async function importJsonFiles(event) {
  const files = [...(event.target.files || [])];
  if (!files.length) return;

  try {
    const imported = [];
    for (const file of files) {
      const payload = JSON.parse(await file.text());
      imported.push(...extractRows(payload));
    }
    allRows = normalizeRows(imported);
    rebuildSessions();
    render();
    statusEl.textContent = `已导入 ${files.length} 个 JSON，共 ${allRows.length} 条。`;
  } catch (error) {
    console.error(error);
    statusEl.textContent = `导入失败：${error.message || error}`;
  }
}

function rebuildSessions() {
  sessions = buildSessions(allRows);
  if (!selectedSessionId && sessions.length) {
    selectedSessionId = sessions[0].sessionId;
  }
}

function render() {
  totalRowsEl.textContent = allRows.length;
  sessionCountEl.textContent = sessions.length;
  labeledCountEl.textContent = sessions.filter((session) => labels[session.sessionId]?.label).length;
  renderSessions();
  renderSelected();
}

function renderSessions() {
  sessionListEl.innerHTML = "";
  const list = onlyUnlabeled ? sessions.filter((session) => !labels[session.sessionId]?.label) : sessions;

  if (!list.length) {
    sessionListEl.innerHTML = '<div class="session-card"><strong>没有批次</strong><span>请读取数据或切换显示条件</span></div>';
    return;
  }

  for (const session of list) {
    const label = labels[session.sessionId];
    const card = document.createElement("article");
    card.className = `session-card ${session.sessionId === selectedSessionId ? "active" : ""}`;
    card.innerHTML = `
      <strong>${escapeHtml(session.sourceNote || "未备注")}</strong>
      <div class="metric-row">
        <div><b>${session.count}</b><span>帧数</span></div>
        <div><b>${Math.round(session.faceRate * 100)}%</b><span>人脸</span></div>
        <div><b>${Math.round(session.audioRate * 100)}%</b><span>音频</span></div>
      </div>
      <span>质量：${session.quality}</span>
      <span>${session.sessionId}</span>
      ${label?.label ? `<span class="tag">${getLabelName(label.label)} · ${label.confidence}/5</span>` : ""}
    `;
    card.addEventListener("click", () => {
      selectedSessionId = session.sessionId;
      render();
    });
    sessionListEl.append(card);
  }
}

function renderSelected() {
  const session = sessions.find((item) => item.sessionId === selectedSessionId);
  if (!session) {
    selectedTitle.textContent = "选择一个批次";
    qualityBadge.textContent = "待选择";
    selectedFaceRate.textContent = "0%";
    selectedAudioRate.textContent = "0%";
    selectedQuality.textContent = "待选择";
    selectedCountEl.textContent = "0";
    selectedMeta.innerHTML = "";
    emotionStatsEl.innerHTML = "";
    return;
  }

  const label = labels[session.sessionId] || {};
  selectedTitle.textContent = session.sourceNote || "未备注";
  qualityBadge.textContent = session.quality;
  selectedFaceRate.textContent = `${Math.round(session.faceRate * 100)}%`;
  selectedAudioRate.textContent = `${Math.round(session.audioRate * 100)}%`;
  selectedQuality.textContent = session.quality;
  selectedCountEl.textContent = session.count;
  selectedMeta.innerHTML = `
    <div><span>帧数</span><strong>${session.count}</strong></div>
    <div><span>人脸</span><strong>${Math.round(session.faceRate * 100)}%</strong></div>
    <div><span>音频</span><strong>${Math.round(session.audioRate * 100)}%</strong></div>
    <div><span>当前标签</span><strong>${label.label ? getLabelName(label.label) : "未标"}</strong></div>
  `;
  renderEmotionStats(session.rows);
  humanLabel.value = label.label || "";
  labelConfidence.value = label.confidence || 3;
  labelNote.value = label.note || "";
}

function renderEmotionStats(rows) {
  emotionStatsEl.innerHTML = "";
  const faceRows = rows.filter((row) => row.faceDetected);
  for (const emotion of emotions) {
    const values = faceRows.map((row) => Number(row.scores?.[emotion.key] || 0));
    const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
    const highCount = values.filter((value) => value >= 35).length;
    const card = document.createElement("article");
    card.className = "emotion-card";
    card.style.setProperty("--emotion-color", emotion.color);
    card.innerHTML = `
      <span>${emotion.label}</span>
      <strong>${Math.round(average)}</strong>
      <span>高分帧 ${highCount}</span>
    `;
    emotionStatsEl.append(card);
  }
}

function saveCurrentLabel(event) {
  event.preventDefault();
  if (!selectedSessionId) return;

  labels[selectedSessionId] = {
    label: humanLabel.value,
    confidence: Number(labelConfidence.value),
    note: labelNote.value.trim(),
    updatedAt: new Date().toISOString(),
  };
  saveLabels(labels);
  render();
  statusEl.textContent = "标签已保存。";
}

function clearCurrentLabel() {
  if (!selectedSessionId) return;
  delete labels[selectedSessionId];
  saveLabels(labels);
  render();
  statusEl.textContent = "标签已清除。";
}

function exportLabeledData() {
  if (!allRows.length) {
    statusEl.textContent = "没有可导出的数据。";
    return;
  }

  const rows = allRows.map((row) => ({
    ...row,
    humanLabel: labels[row.sessionId]?.label || "",
    humanConfidence: labels[row.sessionId]?.confidence || 0,
    humanNote: labels[row.sessionId]?.note || "",
  }));

  download(
    `labeled-expression-database-${new Date().toISOString().replaceAll(":", "-")}.json`,
    JSON.stringify(
      {
        version: 1,
        createdAt: new Date().toISOString(),
        note: "批次级人工标签，不包含原始视频或音频。",
        labels,
        rows,
      },
      null,
      2,
    ),
    "application/json",
  );
}

function exportLabelTable() {
  const lines = [["sessionId", "sourceNote", "label", "confidence", "note", "count", "faceRate", "audioRate"].join(",")];
  for (const session of sessions) {
    const label = labels[session.sessionId] || {};
    lines.push(
      [
        session.sessionId,
        escapeCsv(session.sourceNote || ""),
        label.label || "",
        label.confidence || "",
        escapeCsv(label.note || ""),
        session.count,
        Math.round(session.faceRate * 100),
        Math.round(session.audioRate * 100),
      ].join(","),
    );
  }
  download(`expression-labels-${new Date().toISOString().replaceAll(":", "-")}.csv`, lines.join("\n"), "text/csv;charset=utf-8");
}

function buildSessions(rows) {
  const map = new Map();
  for (const row of rows) {
    const id = row.sessionId || "unknown";
    if (!map.has(id)) {
      map.set(id, {
        sessionId: id,
        sourceNote: row.sourceNote || "未备注",
        count: 0,
        faceCount: 0,
        audioCount: 0,
        rows: [],
      });
    }
    const session = map.get(id);
    session.count += 1;
    session.rows.push(row);
    if (row.faceDetected) session.faceCount += 1;
    if (Number(row.audio?.level || 0) > 0.004) session.audioCount += 1;
  }

  return [...map.values()].map((session) => {
    const faceRate = session.faceCount / Math.max(1, session.count);
    const audioRate = session.audioCount / Math.max(1, session.count);
    let quality = "可用";
    if (session.count < 30 || faceRate < 0.65) quality = "不建议";
    else if (faceRate < 0.82 || audioRate < 0.25) quality = "需复核";
    return {
      ...session,
      faceRate,
      audioRate,
      quality,
    };
  });
}

function extractRows(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.rows)) return payload.rows;
  if (Array.isArray(payload.data)) return payload.data;
  if (Array.isArray(payload.frames)) return payload.frames;
  return [];
}

function normalizeRows(rows) {
  return rows.map((row, index) => {
    const scores = row.scores || {};
    return {
      ...row,
      id: row.id || `${row.sessionId || "import"}-${index}`,
      sessionId: row.sessionId || "unknown",
      sourceNote: row.sourceNote || "未备注",
      faceDetected: Boolean(row.faceDetected ?? row.features ?? row.landmarks),
      scores: {
        happy: Number(scores.happy || row.happy || 0),
        anger: Number(scores.anger || row.anger || 0),
        sadness: Number(scores.sadness || row.sadness || 0),
        surprise: Number(scores.surprise || row.surprise || 0),
        contempt: Number(scores.contempt || row.contempt || 0),
        disgust: Number(scores.disgust || row.disgust || 0),
      },
    };
  });
}

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("aigalss-expression-db", 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("rows")) {
        database.createObjectStore("rows", { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function getAllRows(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("rows", "readonly");
    const request = tx.objectStore("rows").getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function loadSavedLabels() {
  try {
    return JSON.parse(localStorage.getItem("aigalss-expression-labels") || "{}");
  } catch {
    return {};
  }
}

function saveLabels(nextLabels) {
  localStorage.setItem("aigalss-expression-labels", JSON.stringify(nextLabels));
}

function getLabelName(value) {
  const names = {
    happy: "开心",
    anger: "愤怒",
    sadness: "伤心",
    surprise: "吃惊",
    contempt: "鄙夷",
    disgust: "厌恶",
    neutral: "平静",
    mixed: "混合",
    uncertain: "不确定",
  };
  return names[value] || value || "未标";
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function escapeCsv(value) {
  const text = String(value);
  if (!/[",\n]/.test(text)) return text;
  return `"${text.replaceAll('"', '""')}"`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
