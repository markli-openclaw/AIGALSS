const emotionFilter = document.querySelector("#emotionFilter");
const modalityFilter = document.querySelector("#modalityFilter");
const emotionSummary = document.querySelector("#emotionSummary");
const sourceList = document.querySelector("#sourceList");

let sourceDb;

emotionFilter.addEventListener("change", render);
modalityFilter.addEventListener("change", render);

loadSources();

async function loadSources() {
  try {
    const response = await fetch("./emotion_sources.json");
    sourceDb = await response.json();
    render();
  } catch (error) {
    console.error(error);
    sourceList.innerHTML = '<article class="source-card"><h2>来源库加载失败</h2><p>请确认 emotion_sources.json 已上传。</p></article>';
  }
}

function render() {
  if (!sourceDb) return;
  renderEmotionSummary();
  renderSources();
}

function renderEmotionSummary() {
  const selected = emotionFilter.value;
  const entries = Object.entries(sourceDb.targetEmotions).filter(([key]) => selected === "all" || key === selected);
  emotionSummary.innerHTML = "";
  for (const [key, emotion] of entries) {
    const directCount = sourceDb.sources.filter((source) => source.supports[key] === "direct").length;
    const partialCount = sourceDb.sources.filter((source) => source.supports[key] === "partial").length;
    const card = document.createElement("article");
    card.className = "emotion-card";
    card.style.setProperty("--emotion-color", getEmotionColor(key));
    card.innerHTML = `
      <h2>${emotion.zh}</h2>
      <p>直接来源 <strong>${directCount}</strong> 个，部分来源 <strong>${partialCount}</strong> 个</p>
      <p>核心 AU：${emotion.coreAUs.join(" / ")}</p>
      <p>子类型：${emotion.subtypes.join("、")}</p>
    `;
    emotionSummary.append(card);
  }
}

function renderSources() {
  const selectedEmotion = emotionFilter.value;
  const selectedModality = modalityFilter.value;
  const sources = sourceDb.sources.filter((source) => {
    if (selectedEmotion !== "all" && !["direct", "partial"].includes(source.supports[selectedEmotion])) return false;
    if (selectedModality !== "all" && !source.modality.includes(selectedModality)) return false;
    return true;
  });

  sourceList.innerHTML = "";
  for (const source of sources) {
    const card = document.createElement("article");
    card.className = "source-card";
    card.innerHTML = `
      <header>
        <div>
          <h2>${source.name}</h2>
          <p>${source.role}</p>
        </div>
        <a href="${source.url}" target="_blank" rel="noreferrer">来源</a>
      </header>
      <div class="badges">
        ${source.type.map((item) => `<span class="badge">${item}</span>`).join("")}
        ${source.modality.map((item) => `<span class="badge">${item}</span>`).join("")}
      </div>
      <div class="support-grid">
        ${Object.entries(sourceDb.targetEmotions)
          .map(([key, emotion]) => `<div class="support ${source.supports[key]}">${emotion.zh}<br>${supportName(source.supports[key])}</div>`)
          .join("")}
      </div>
      <p><strong>规模：</strong>${source.scale}</p>
      <p><strong>使用：</strong>${source.access}</p>
    `;
    sourceList.append(card);
  }
}

function supportName(value) {
  if (value === "direct") return "直接";
  if (value === "partial") return "部分";
  return "无";
}

function getEmotionColor(key) {
  const colors = {
    happy: "var(--happy)",
    anger: "var(--anger)",
    sadness: "var(--sadness)",
    surprise: "var(--surprise)",
    contempt: "var(--contempt)",
    disgust: "var(--disgust)",
  };
  return colors[key] || "var(--happy)";
}
