const sourceVideo = document.querySelector("#sourceVideo");
const previewCanvas = document.querySelector("#previewCanvas");
const ctx = previewCanvas.getContext("2d");
const emptyState = document.querySelector("#emptyState");
const videoFile = document.querySelector("#videoFile");
const sampleRate = document.querySelector("#sampleRate");
const startAnalysis = document.querySelector("#startAnalysis");
const stopAnalysis = document.querySelector("#stopAnalysis");
const exportJson = document.querySelector("#exportJson");
const exportCsv = document.querySelector("#exportCsv");
const progress = document.querySelector("#progress");
const statusEl = document.querySelector("#status");
const frameCountEl = document.querySelector("#frameCount");
const faceCountEl = document.querySelector("#faceCount");
const timePointEl = document.querySelector("#timePoint");

const scoreEls = {
  happy: document.querySelector("#happyValue"),
  anger: document.querySelector("#angerValue"),
  sadness: document.querySelector("#sadnessValue"),
  surprise: document.querySelector("#surpriseValue"),
  contempt: document.querySelector("#contemptValue"),
  disgust: document.querySelector("#disgustValue"),
};

const cdnBases = [
  "https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh",
  "https://unpkg.com/@mediapipe/face_mesh",
];

let faceMesh;
let videoUrl;
let stopRequested = false;
let analyzedRows = [];
let baselineSamples = [];
let baseline = null;
let fileMeta = null;
let frameCount = 0;
let faceCount = 0;

videoFile.addEventListener("change", onVideoSelected);
startAnalysis.addEventListener("click", runAnalysis);
stopAnalysis.addEventListener("click", () => {
  stopRequested = true;
  statusEl.textContent = "正在停止...";
});
exportJson.addEventListener("click", () => exportData("json"));
exportCsv.addEventListener("click", () => exportData("csv"));

async function onVideoSelected(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = URL.createObjectURL(file);
  sourceVideo.src = videoUrl;
  emptyState.style.display = "none";
  fileMeta = {
    name: file.name,
    type: file.type,
    size: file.size,
    lastModified: file.lastModified,
  };

  await waitForEvent(sourceVideo, "loadedmetadata");
  resizeCanvas();
  drawVideoFrame();
  resetState();
  statusEl.textContent = `已选择视频：${file.name}，时长 ${sourceVideo.duration.toFixed(2)} 秒。`;
}

async function runAnalysis() {
  if (!sourceVideo.src) {
    statusEl.textContent = "请先选择视频。";
    return;
  }

  resetState();
  stopRequested = false;
  startAnalysis.disabled = true;

  try {
    await loadFaceMesh();
    const fps = Number(sampleRate.value);
    const duration = sourceVideo.duration;
    const step = 1 / fps;
    const totalFrames = Math.max(1, Math.floor(duration * fps));

    statusEl.textContent = "开始分析视频帧...";
    for (let time = 0, index = 0; time < duration; time += step, index += 1) {
      if (stopRequested) break;
      await seekVideo(time);
      resizeCanvas();
      const results = await estimateFace(sourceVideo);
      handleFrame(results, time, index);
      progress.value = Math.min(100, Math.round((index / totalFrames) * 100));
      await pauseForUi();
    }

    progress.value = stopRequested ? progress.value : 100;
    statusEl.textContent = stopRequested
      ? `已停止。已处理 ${frameCount} 帧，检测到 ${faceCount} 帧有人脸。`
      : `分析完成。已处理 ${frameCount} 帧，检测到 ${faceCount} 帧有人脸。`;
  } catch (error) {
    console.error(error);
    statusEl.textContent = `分析失败：${error.message || error}`;
  } finally {
    startAnalysis.disabled = false;
  }
}

async function loadFaceMesh() {
  if (faceMesh) return;
  if (!window.FaceMesh) {
    throw new Error("FaceMesh 脚本未加载，请刷新页面重试。");
  }

  statusEl.textContent = "正在检查模型资源...";
  const cdnBase = await findWorkingCdn();
  statusEl.textContent = "正在初始化模型...";

  faceMesh = new FaceMesh({
    locateFile: (file) => `${cdnBase}/${file}`,
  });
  faceMesh.setOptions({
    maxNumFaces: 1,
    refineLandmarks: true,
    minDetectionConfidence: 0.55,
    minTrackingConfidence: 0.55,
  });
}

async function estimateFace(image) {
  return new Promise((resolve) => {
    faceMesh.onResults(resolve);
    faceMesh.send({ image });
  });
}

function handleFrame(results, time, index) {
  frameCount += 1;
  frameCountEl.textContent = frameCount;
  timePointEl.textContent = `${time.toFixed(2)}s`;
  drawResults(results);

  if (!results.multiFaceLandmarks?.length) {
    analyzedRows.push({
      frameIndex: index,
      time,
      faceDetected: false,
      scores: zeroScores(),
      features: null,
      landmarks: null,
    });
    return;
  }

  faceCount += 1;
  faceCountEl.textContent = faceCount;

  const landmarks = results.multiFaceLandmarks[0];
  const features = extractFeatures(landmarks, time * 1000);

  if (!baseline && baselineSamples.length < 20) {
    baselineSamples.push(features);
    if (baselineSamples.length === 20) {
      baseline = averageFeatures(baselineSamples);
    }
  }

  const scores = baseline ? inferScores(features, baseline) : zeroScores();
  updateScores(scores);

  analyzedRows.push({
    frameIndex: index,
    time: Number(time.toFixed(4)),
    faceDetected: true,
    scores,
    features,
    landmarks: landmarks.map((point) => ({
      x: Number(point.x.toFixed(6)),
      y: Number(point.y.toFixed(6)),
      z: Number((point.z || 0).toFixed(6)),
    })),
  });
}

function drawResults(results) {
  drawVideoFrame();
  if (!results.multiFaceLandmarks?.length) return;

  const landmarks = results.multiFaceLandmarks[0];
  drawConnectors(ctx, landmarks, FACEMESH_TESSELATION, {
    color: "rgba(69, 212, 131, 0.18)",
    lineWidth: 1,
  });
  drawConnectors(ctx, landmarks, FACEMESH_RIGHT_EYE, {
    color: "rgba(244, 198, 79, 0.95)",
    lineWidth: 1,
  });
  drawConnectors(ctx, landmarks, FACEMESH_LEFT_EYE, {
    color: "rgba(244, 198, 79, 0.95)",
    lineWidth: 1,
  });
  drawConnectors(ctx, landmarks, FACEMESH_LIPS, {
    color: "rgba(240, 77, 66, 0.95)",
    lineWidth: 1,
  });
}

function drawVideoFrame() {
  ctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
  if (!sourceVideo.videoWidth) return;
  ctx.drawImage(sourceVideo, 0, 0, previewCanvas.width, previewCanvas.height);
}

function extractFeatures(landmarks, time) {
  const faceWidth = distance(landmarks[234], landmarks[454]);
  const faceHeight = distance(landmarks[10], landmarks[152]);
  const scale = Math.max(0.001, (faceWidth + faceHeight) / 2);
  const leftEyeOpen = distance(landmarks[159], landmarks[145]) / scale;
  const rightEyeOpen = distance(landmarks[386], landmarks[374]) / scale;
  const mouthOpen = distance(landmarks[13], landmarks[14]) / scale;
  const mouthWidth = distance(landmarks[61], landmarks[291]) / scale;
  const browLeft = distance(landmarks[65], landmarks[159]) / scale;
  const browRight = distance(landmarks[295], landmarks[386]) / scale;
  const browCenter = distance(landmarks[9], landmarks[168]) / scale;
  const leftMouthCorner = landmarks[61];
  const rightMouthCorner = landmarks[291];
  const mouthCenterY = (landmarks[13].y + landmarks[14].y) / 2;
  const mouthCornerLift =
    ((mouthCenterY - leftMouthCorner.y) + (mouthCenterY - rightMouthCorner.y)) / 2 / scale;
  const mouthAsymmetry = Math.abs(leftMouthCorner.y - rightMouthCorner.y) / scale;
  const upperLipRaise = Math.max(0, landmarks[0].y - landmarks[13].y) / scale;
  const noseWrinkle = distance(landmarks[1], landmarks[2]) / scale;
  const jawDrop = distance(landmarks[13], landmarks[152]) / scale;
  const noseX = landmarks[1].x;
  const faceCenterX = (landmarks[234].x + landmarks[454].x) / 2;
  const headTurn = Math.abs(noseX - faceCenterX) / Math.max(0.001, Math.abs(landmarks[454].x - landmarks[234].x));
  const gazeBalance =
    Math.abs(distance(landmarks[468], landmarks[33]) - distance(landmarks[468], landmarks[133])) +
    Math.abs(distance(landmarks[473], landmarks[362]) - distance(landmarks[473], landmarks[263]));
  const eyeOpen = (leftEyeOpen + rightEyeOpen) / 2;

  return roundFeatureObject({
    time,
    leftEyeOpen,
    rightEyeOpen,
    eyeOpen,
    mouthOpen,
    mouthWidth,
    browLeft,
    browRight,
    browCenter,
    mouthCornerLift,
    mouthAsymmetry,
    upperLipRaise,
    noseWrinkle,
    jawDrop,
    headTurn,
    gazeBalance,
  });
}

function inferScores(current, base) {
  const eyeWiden = deadzone(current.eyeOpen - base.eyeOpen, 0.006);
  const eyeNarrow = deadzone(base.eyeOpen - current.eyeOpen, 0.005);
  const mouthOpenLift = deadzone(current.mouthOpen - base.mouthOpen, 0.005);
  const mouthWidthLift = deadzone(current.mouthWidth - base.mouthWidth, 0.006);
  const mouthNarrow = deadzone(base.mouthWidth - current.mouthWidth, 0.006);
  const browAsymmetry = Math.abs(current.browLeft - current.browRight);
  const browDrop =
    deadzone(base.browLeft - current.browLeft, 0.004) + deadzone(base.browRight - current.browRight, 0.004);
  const browRaise =
    deadzone(current.browLeft - base.browLeft, 0.004) + deadzone(current.browRight - base.browRight, 0.004);
  const browChange =
    deadzone(Math.abs(current.browLeft - base.browLeft), 0.004) +
    deadzone(Math.abs(current.browRight - base.browRight), 0.004) +
    deadzone(Math.abs(current.browCenter - base.browCenter), 0.004);
  const smileLift = deadzone(current.mouthCornerLift - base.mouthCornerLift, 0.004);
  const frownLift = deadzone(base.mouthCornerLift - current.mouthCornerLift, 0.004);
  const asymmetryLift = deadzone(current.mouthAsymmetry - base.mouthAsymmetry, 0.004);
  const lipRaise = deadzone(current.upperLipRaise - base.upperLipRaise, 0.004);
  const noseChange = deadzone(Math.abs(current.noseWrinkle - base.noseWrinkle), 0.004);
  const disgustCombo = Math.min(lipRaise * 820, noseChange * 760);
  const angerCombo = Math.min(browDrop * 520, eyeNarrow * 380);
  const surpriseCombo = Math.min(eyeWiden * 620, mouthOpenLift * 420);
  const sadnessCombo = Math.min(frownLift * 640, browRaise * 260);

  return {
    happy: Math.round(clampScore(smileLift * 820 + mouthWidthLift * 520 + mouthOpenLift * 70 - browDrop * 110)),
    anger: Math.round(clampScore(angerCombo + browDrop * 260 + mouthNarrow * 160)),
    sadness: Math.round(clampScore(sadnessCombo + frownLift * 360 + eyeNarrow * 80 + mouthNarrow * 80 - mouthWidthLift * 120)),
    surprise: Math.round(clampScore(surpriseCombo + eyeWiden * 240 + mouthOpenLift * 240 + browRaise * 170)),
    contempt: Math.round(clampScore(asymmetryLift * 880 + deadzone(browAsymmetry, 0.006) * 80 - current.headTurn * 28)),
    disgust: Math.round(clampScore(disgustCombo + lipRaise * 210 + noseChange * 180 + browChange * 75 + eyeNarrow * 55)),
  };
}

function updateScores(scores) {
  for (const [key, value] of Object.entries(scores)) {
    scoreEls[key].textContent = value;
  }
}

function exportData(type) {
  if (!analyzedRows.length) {
    statusEl.textContent = "没有可导出的分析数据。";
    return;
  }

  const timestamp = new Date().toISOString().replaceAll(":", "-");
  if (type === "json") {
    const payload = {
      version: 1,
      createdAt: new Date().toISOString(),
      file: fileMeta,
      sampleRate: Number(sampleRate.value),
      baseline,
      rows: analyzedRows,
    };
    download(`expression-analysis-${timestamp}.json`, JSON.stringify(payload, null, 2), "application/json");
    return;
  }

  const csv = toCsv(analyzedRows);
  download(`expression-analysis-${timestamp}.csv`, csv, "text/csv;charset=utf-8");
}

function toCsv(rows) {
  const columns = [
    "frameIndex",
    "time",
    "faceDetected",
    "happy",
    "anger",
    "sadness",
    "surprise",
    "contempt",
    "disgust",
    "eyeOpen",
    "mouthOpen",
    "mouthWidth",
    "mouthCornerLift",
    "mouthAsymmetry",
    "browLeft",
    "browRight",
    "headTurn",
    "gazeBalance",
  ];
  const lines = [columns.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.frameIndex,
        row.time,
        row.faceDetected,
        row.scores.happy,
        row.scores.anger,
        row.scores.sadness,
        row.scores.surprise,
        row.scores.contempt,
        row.scores.disgust,
        row.features?.eyeOpen ?? "",
        row.features?.mouthOpen ?? "",
        row.features?.mouthWidth ?? "",
        row.features?.mouthCornerLift ?? "",
        row.features?.mouthAsymmetry ?? "",
        row.features?.browLeft ?? "",
        row.features?.browRight ?? "",
        row.features?.headTurn ?? "",
        row.features?.gazeBalance ?? "",
      ].join(","),
    );
  }
  return lines.join("\n");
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

function resetState() {
  analyzedRows = [];
  baselineSamples = [];
  baseline = null;
  frameCount = 0;
  faceCount = 0;
  progress.value = 0;
  frameCountEl.textContent = "0";
  faceCountEl.textContent = "0";
  timePointEl.textContent = "0.00s";
  updateScores(zeroScores());
}

function resizeCanvas() {
  const width = sourceVideo.videoWidth || 1280;
  const height = sourceVideo.videoHeight || 720;
  if (previewCanvas.width !== width || previewCanvas.height !== height) {
    previewCanvas.width = width;
    previewCanvas.height = height;
  }
}

async function seekVideo(time) {
  sourceVideo.currentTime = Math.min(time, sourceVideo.duration);
  await waitForEvent(sourceVideo, "seeked");
}

function waitForEvent(target, eventName) {
  return new Promise((resolve) => {
    target.addEventListener(eventName, resolve, { once: true });
  });
}

function pauseForUi() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

async function findWorkingCdn() {
  for (const base of cdnBases) {
    try {
      await withTimeout(fetch(`${base}/face_mesh_solution_packed_assets_loader.js`, { cache: "no-store" }), 8000);
      return base;
    } catch (error) {
      console.warn(`CDN unavailable: ${base}`, error);
    }
  }
  throw new Error("模型资源加载失败，请换网络后重试。");
}

function withTimeout(promise, timeoutMs, message = "网络请求超时") {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(message)), timeoutMs);
    }),
  ]);
}

function averageFeatures(samples) {
  const keys = Object.keys(samples[0]).filter((key) => key !== "time");
  return keys.reduce((average, key) => {
    average[key] = Number((samples.reduce((sum, item) => sum + item[key], 0) / samples.length).toFixed(6));
    return average;
  }, {});
}

function zeroScores() {
  return {
    happy: 0,
    anger: 0,
    sadness: 0,
    surprise: 0,
    contempt: 0,
    disgust: 0,
  };
}

function roundFeatureObject(features) {
  return Object.fromEntries(
    Object.entries(features).map(([key, value]) => [
      key,
      key === "time" ? Math.round(value) : Number(value.toFixed(6)),
    ]),
  );
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
}

function clampScore(value) {
  return Math.max(0, Math.min(100, value));
}

function deadzone(value, threshold) {
  return Math.max(0, value - threshold);
}
