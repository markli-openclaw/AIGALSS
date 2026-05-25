const loadLocal = document.querySelector("#loadLocal");
const jsonFiles = document.querySelector("#jsonFiles");
const exportJson = document.querySelector("#exportJson");
const exportCsv = document.querySelector("#exportCsv");
const removeBad = document.querySelector("#removeBad");
const statusEl = document.querySelector("#status");
const totalRowsEl = document.querySelector("#totalRows");
const faceRateEl = document.querySelector("#faceRate");
const audioRateEl = document.querySelector("#audioRate");
const sessionCountEl = document.querySelector("#sessionCount");
const sourceFilter = document.querySelector("#sourceFilter");
const emotionFilter = document.querySelector("#emotionFilter");
const minScore = document.querySelector("#minScore");
const faceOnly = document.querySelector("#faceOnly");
const sessionsEl = document.querySelector("#sessions");
const emotionStatsEl = document.querySelector("#emotionStats");

const emotions = [
  { key: "happy", label: "开心", color: "var(--happy)" },
  { key: "anger", label: "愤怒", color: "var(--anger)" },
  { key: "sadness", label: "伤心", color: "var(--sadness)" },
  { key: "surprise", label: "吃惊", color: "var(--surprise)" },
  { key: "contempt", label: "鄙夷", color: "var(--contempt)" },
  { key: "disgust", label: "厌恶", color: "var(--disgust)" },
];

let allRows = [];
let visibleRows = [];
let hiddenSessions = new Set();

loadLocal.addEventListener("click", loadLocalDb);
jsonFiles.addEventListener("change", importJsonFiles);
exportJson.addEventListener("click", () => exportRows("json"));
exportCsv.addEventListener("click", () => exportRows("csv"));
removeBad.addEventListener("click", removeLowQualitySessions);
sourceFilter.addEventListener("change", applyFilters);
emotionFilter.addEventListener("change", applyFilters);
minScore.addEventListener("input", applyFilters);
faceOnly.addEventListener("change", applyFilters);

render();

async function loadLocalDb() {
  try {
    const db = await openDb();
    allRows = normalizeRows(await getAllRows(db));
    hiddenSessions = new Set();
    updateSourceFilter();
    applyFilters();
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
    hiddenSessions = new Set();
    updateSourceFilter();
    applyFilters();
    statusEl.textContent = `已导入 ${files.length} 个 JSON，共 ${allRows.length} 条。`;
  } catch (error) {
    console.error(error);
    statusEl.textContent = `导入失败：${error.message || error}`;
  }
}

function applyFilters() {
  const source = sourceFilter.value || "all";
  const emotion = emotionFilter.value;
  const threshold = Number(minScore.value || 0);

  visibleRows = allRows.filter((row) => {
    if (hiddenSessions.has(row.sessionId)) return false;
    if (source !== "all" && (row.sourceNote || "未备注") !== source) return false;
    if (faceOnly.checked && !row.faceDetected) return false;
    if (emotion !== "all" && Number(row.scores?.[emotion] || 0) < threshold) return false;
    if (emotion === "all" && threshold > 0 && getTopScore(row) < threshold) return false;
    return true;
  });

  render();
}

function render() {
  const total = visibleRows.length;
  const faceRows = visibleRows.filter((row) => row.faceDetected).length;
  const audioRows = visibleRows.filter((row) => Number(row.audio?.level || 0) > 0.004).length;
  const sessions = buildSessions(visibleRows);

  totalRowsEl.textContent = total;
  faceRateEl.textContent = `${Math.round((faceRows / Math.max(1, total)) * 100)}%`;
  audioRateEl.textContent = `${Math.round((audioRows / Math.max(1, total)) * 100)}%`;
  sessionCountEl.textContent = sessions.length;

  renderSessions(sessions);
  renderEmotionStats(visibleRows);
}

function renderSessions(sessions) {
  sessionsEl.innerHTML = "";
  if (!sessions.length) {
    sessionsEl.innerHTML = '<div class="session-card"><strong>没有匹配数据</strong><span>请读取数据库或调整筛选条件</span></div>';
    return;
  }

  for (const session of sessions) {
    const card = document.createElement("article");
    card.className = "session-card";
    card.innerHTML = `
      <div>
        <strong>${escapeHtml(session.sourceNote || "未备注")}</strong>
        <span>${session.sessionId}</span>
      </div>
      <div>
        <strong>${session.count}</strong>
        <span>帧数</span>
      </div>
      <div>
        <strong>${Math.round(session.faceRate * 100)}%</strong>
        <span>人脸</span>
      </div>
      <div>
        <strong>${Math.round(session.audioRate * 100)}%</strong>
        <span>音频</span>
      </div>
      <div>
        <strong class="${session.qualityClass}">${session.quality}</strong>
        <span>质量</span>
      </div>
    `;
    sessionsEl.append(card);
  }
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
      });
    }
    const session = map.get(id);
    session.count += 1;
    if (row.faceDetected) session.faceCount += 1;
    if (Number(row.audio?.level || 0) > 0.004) session.audioCount += 1;
  }

  return [...map.values()].map((session) => {
    const faceRate = session.faceCount / Math.max(1, session.count);
    const audioRate = session.audioCount / Math.max(1, session.count);
    let quality = "可用";
    let qualityClass = "quality-good";
    if (session.count < 30 || faceRate < 0.65) {
      quality = "不建议";
      qualityClass = "quality-bad";
    } else if (faceRate < 0.82 || audioRate < 0.25) {
      quality = "需复核";
      qualityClass = "quality-warn";
    }

    return {
      ...session,
      faceRate,
      audioRate,
      quality,
      qualityClass,
    };
  });
}

function removeLowQualitySessions() {
  const badSessions = buildSessions(visibleRows)
    .filter((session) => session.quality === "不建议")
    .map((session) => session.sessionId);
  for (const id of badSessions) hiddenSessions.add(id);
  applyFilters();
  statusEl.textContent = `已从当前视图移除 ${badSessions.length} 个低质量批次。不会删除原始数据库。`;
}

function updateSourceFilter() {
  const current = sourceFilter.value || "all";
  const sources = [...new Set(allRows.map((row) => row.sourceNote || "未备注"))].sort();
  sourceFilter.innerHTML = '<option value="all">全部</option>';
  for (const source of sources) {
    const option = document.createElement("option");
    option.value = source;
    option.textContent = source;
    sourceFilter.append(option);
  }
  sourceFilter.value = sources.includes(current) ? current : "all";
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

async function exportRows(type) {
  if (!visibleRows.length) {
    statusEl.textContent = "没有可导出的筛选数据。";
    return;
  }

  const timestamp = new Date().toISOString().replaceAll(":", "-");
  if (type === "json") {
    download(
      `clean-expression-database-${timestamp}.json`,
      JSON.stringify(
        {
          version: 1,
          createdAt: new Date().toISOString(),
          note: "由数据库管理页筛选导出，不包含原始视频或音频。",
          rows: visibleRows,
        },
        null,
        2,
      ),
      "application/json",
    );
    return;
  }

  download(`clean-expression-database-${timestamp}.csv`, toCsv(visibleRows), "text/csv;charset=utf-8");
}

function toCsv(rows) {
  const columns = [
    "sessionId",
    "createdAt",
    "sourceNote",
    "faceDetected",
    "happy",
    "anger",
    "sadness",
    "surprise",
    "contempt",
    "disgust",
    "audioLevel",
    "audioPitch",
    "audioStress",
    "eyeOpen",
    "mouthOpen",
    "mouthWidth",
    "mouthCornerLift",
    "mouthAsymmetry",
    "headTurn",
  ];
  const lines = [columns.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.sessionId,
        row.createdAt || "",
        escapeCsv(row.sourceNote || ""),
        row.faceDetected,
        row.scores?.happy ?? 0,
        row.scores?.anger ?? 0,
        row.scores?.sadness ?? 0,
        row.scores?.surprise ?? 0,
        row.scores?.contempt ?? 0,
        row.scores?.disgust ?? 0,
        row.audio?.level ?? 0,
        row.audio?.pitch ?? 0,
        row.audio?.stress ?? 0,
        row.features?.eyeOpen ?? "",
        row.features?.mouthOpen ?? "",
        row.features?.mouthWidth ?? "",
        row.features?.mouthCornerLift ?? "",
        row.features?.mouthAsymmetry ?? "",
        row.features?.headTurn ?? "",
      ].join(","),
    );
  }
  return lines.join("\n");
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

function getTopScore(row) {
  return Math.max(...emotions.map((emotion) => Number(row.scores?.[emotion.key] || 0)));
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
