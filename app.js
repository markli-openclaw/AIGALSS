const video = document.querySelector("#video");
const videoBackdrop = document.querySelector("#videoBackdrop");
const backdropCtx = videoBackdrop.getContext("2d");
const overlay = document.querySelector("#overlay");
const ctx = overlay.getContext("2d");
const stage = document.querySelector(".stage");
const statusEl = document.querySelector("#status");
const startButton = document.querySelector("#startButton");
const calibrateButton = document.querySelector("#calibrateButton");
const switchCameraButton = document.querySelector("#switchCamera");
const mainStateEl = document.querySelector("#mainState");
const mainScoreEl = document.querySelector("#mainScore");
const voiceLevelEl = document.querySelector("#voiceLevel");
const pitchBars = [...document.querySelectorAll("#pitchBars i")];
const voiceWave = document.querySelector("#voiceWave");
const voiceWaveCtx = voiceWave.getContext("2d");
const floatingHud = document.querySelector("#floatingHud");
const fieldNote = document.querySelector("#fieldNote");
const fieldRecordButton = document.querySelector("#fieldRecordButton");
const fieldPauseButton = document.querySelector("#fieldPauseButton");
const fieldExportButton = document.querySelector("#fieldExportButton");
const fieldFrameCount = document.querySelector("#fieldFrameCount");
const faceQualityEl = document.querySelector("#faceQuality");
const audioQualityEl = document.querySelector("#audioQuality");
const lightQualityEl = document.querySelector("#lightQuality");

const FACE_BASELINE_KEY = "aigalss.faceBaseline.v2";
const VOICE_BASELINE_KEY = "aigalss.voiceBaseline.v2";
const TARGET_EMOTIONS = ["happy", "anger", "sadness", "surprise", "contempt", "disgust"];
const meters = {
  happy: null,
  anger: null,
  sadness: null,
  surprise: null,
  contempt: null,
  disgust: null,
};
const topEmotionA = document.querySelector("#topEmotionA");
const topEmotionB = document.querySelector("#topEmotionB");

const cdnBases = [
  "https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh",
  "https://unpkg.com/@mediapipe/face_mesh",
];

let faceMesh;
let camera;
let audioContext;
let audioStream;
let analyser;
let audioData;
let pitchBuffer = [];
let cameraFacing = "user";
let baselineSamples = [];
let baseline = loadStoredObject(FACE_BASELINE_KEY);
let voiceBaselineSamples = [];
let voiceBaseline = loadStoredObject(VOICE_BASELINE_KEY);
let currentVoiceScores = zeroScores();
let currentVoiceFeatures = {
  level: 0,
  pitch: 0,
  pitchChange: 0,
  stress: 0,
};
let smoothVoiceLevel = 0;
let smoothPitch = 0;
let smoothStress = 0;
let smoothWave = Array.from({ length: 48 }, () => 0);
let recentFeatures = [];
let smoothedScores = zeroScores();
let lastPrimaryFaceBox = null;
let refiningInitialBaseline = !baseline;
let activeVisionScores = zeroScores();
let activeFusedScores = zeroScores();
let fieldSession = null;
let fieldRecording = false;
let fieldPaused = false;
let lastFrameCapturedAt = 0;
let lightSampleCanvas;
let lastQuality = {
  face: null,
  audio: null,
  light: null,
};
let backdropFramePending = false;

startButton.addEventListener("click", start);
calibrateButton.addEventListener("click", resetBaseline);
fieldRecordButton.addEventListener("click", toggleFieldRecording);
fieldPauseButton.addEventListener("click", toggleFieldPause);
fieldExportButton.addEventListener("click", exportFieldSession);
switchCameraButton.addEventListener("click", async () => {
  cameraFacing = cameraFacing === "user" ? "environment" : "user";
  updateCameraButton();
  if (!camera) {
    statusEl.textContent = cameraFacing === "user" ? "已选择前置摄像头，点击启动后生效。" : "已选择后置摄像头，点击启动后生效。";
    return;
  }

  switchCameraButton.disabled = true;
  statusEl.textContent = cameraFacing === "user" ? "正在切换到前置摄像头..." : "正在切换到后置摄像头...";
  try {
    await camera.stop();
    await startCamera();
    statusEl.textContent = cameraFacing === "user" ? "已切换到前置摄像头，正在实时分析。" : "已切换到后置摄像头，正在实时分析。";
  } catch (error) {
    console.error(error);
    statusEl.textContent = `摄像头切换失败：${error.message || error}`;
  } finally {
    switchCameraButton.disabled = false;
  }
});
updateCameraButton();

async function start() {
  startButton.disabled = true;
  try {
    await loadFaceMesh();
    statusEl.textContent = "模型初始化完成，正在请求手机摄像头和麦克风权限...";
    await startAudio();
    await startCamera();
    startButton.textContent = "运行中";
    statusEl.textContent = baseline
      ? "已启动，使用已保存面部基线直接实时分析。"
      : "已启动，检测到第一张清晰脸后会立即分析。";
  } catch (error) {
    console.error(error);
    statusEl.textContent = `启动失败：${error.message || error}`;
    startButton.disabled = false;
  }
}

async function loadFaceMesh() {
  if (faceMesh) return;
  if (!window.FaceMesh || !window.Camera) {
    throw new Error("模型脚本没有加载完成，请刷新页面重试。");
  }

  statusEl.textContent = "正在检查面部关键点模型资源...";
  const cdnBase = await findWorkingCdn();
  statusEl.textContent = "正在初始化面部关键点模型...";
  faceMesh = new FaceMesh({
    locateFile: (file) => `${cdnBase}/${file}`,
  });

  faceMesh.setOptions({
    maxNumFaces: 4,
    refineLandmarks: true,
    minDetectionConfidence: 0.55,
    minTrackingConfidence: 0.55,
  });

  faceMesh.onResults(onResults);
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("当前浏览器不支持摄像头调用，请用手机 Chrome、Edge 或 Safari 打开 HTTPS 地址。");
  }

  camera = new Camera(video, {
    facingMode: cameraFacing,
    width: 720,
    height: 1280,
    onFrame: async () => {
      await faceMesh.send({ image: video });
    },
  });
  await withTimeout(camera.start(), 15000, "摄像头启动超时，请确认已允许摄像头权限，并关闭其他正在使用摄像头的 App。");
}

async function startAudio() {
  if (audioContext) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("当前浏览器不支持麦克风调用，请用手机 Chrome、Edge 或 Safari 打开 HTTPS 地址。");
  }

  audioStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    video: false,
  });

  audioContext = new (window.AudioContext || window.webkitAudioContext)();
  if (audioContext.state === "suspended") {
    await audioContext.resume();
  }

  const source = audioContext.createMediaStreamSource(audioStream);
  analyser = audioContext.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.72;
  audioData = new Float32Array(analyser.fftSize);
  source.connect(analyser);
  requestAnimationFrame(analyzeAudio);
}

function resetBaseline() {
  baselineSamples = [];
  baseline = null;
  voiceBaselineSamples = [];
  voiceBaseline = null;
  recentFeatures = [];
  pitchBuffer = [];
  smoothedScores = zeroScores();
  currentVoiceScores = zeroScores();
  refiningInitialBaseline = true;
  clearStoredObject(FACE_BASELINE_KEY);
  clearStoredObject(VOICE_BASELINE_KEY);
  statusEl.textContent = "基线已清除。下一张清晰脸会立即作为新基线，并直接进入分析。";
}

function onResults(results) {
  resizeCanvas(results.image);
  updateVideoBackdrop();
  drawResult(results);
  analyzeResult(results);
}

function resizeCanvas(image) {
  const width = overlay.clientWidth || image?.width || video.videoWidth;
  const height = overlay.clientHeight || image?.height || video.videoHeight;
  if (overlay.width !== width || overlay.height !== height) {
    overlay.width = width;
    overlay.height = height;
  }
  if (videoBackdrop.width !== width || videoBackdrop.height !== height) {
    videoBackdrop.width = width;
    videoBackdrop.height = height;
  }
}

function drawResult(results) {
  ctx.save();
  ctx.clearRect(0, 0, overlay.width, overlay.height);
  lastPrimaryFaceBox = null;

  if (results.multiFaceLandmarks?.length) {
    results.multiFaceLandmarks.forEach((face, index) => {
      const landmarks = mapLandmarksToCanvas(face);
      const box = drawFaceBox(landmarks, index);
      if (index === 0) {
        lastPrimaryFaceBox = box;
      }
    });
  } else {
    positionFloatingHud(null);
  }

  ctx.restore();
}

function mapLandmarksToCanvas(landmarks) {
  const rect = getVideoDisplayRect();
  return landmarks.map((point) => ({
    x: (rect.x + point.x * rect.width) / overlay.width,
    y: (rect.y + point.y * rect.height) / overlay.height,
    z: point.z,
  }));
}

function getVideoDisplayRect() {
  const videoWidth = video.videoWidth || overlay.width;
  const videoHeight = video.videoHeight || overlay.height;
  const canvasWidth = overlay.width;
  const canvasHeight = overlay.height;
  const containScale = Math.min(canvasWidth / videoWidth, canvasHeight / videoHeight);
  const width = videoWidth * containScale;
  const height = videoHeight * containScale;
  return {
    x: (canvasWidth - width) / 2,
    y: (canvasHeight - height) / 2,
    width,
    height,
  };
}

function drawFaceBox(landmarks, index) {
  const xs = landmarks.map((point) => point.x * overlay.width);
  const ys = landmarks.map((point) => point.y * overlay.height);
  const minX = Math.max(0, Math.min(...xs));
  const maxX = Math.min(overlay.width, Math.max(...xs));
  const minY = Math.max(0, Math.min(...ys));
  const maxY = Math.min(overlay.height, Math.max(...ys));
  const padding = Math.max(8, (maxX - minX) * 0.08);
  const x = Math.max(0, minX - padding);
  const y = Math.max(0, minY - padding);
  const width = Math.min(overlay.width - x, maxX - minX + padding * 2);
  const height = Math.min(overlay.height - y, maxY - minY + padding * 2);

  ctx.save();
  ctx.strokeStyle = index === 0 ? "rgba(81, 210, 138, 0.96)" : "rgba(85, 215, 255, 0.9)";
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = 2;
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = 8;
  drawCornerBox(x, y, width, height, Math.min(28, width * 0.18, height * 0.18));
  ctx.shadowBlur = 0;
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.fillText(`FACE ${index + 1}`, x + 4, Math.max(14, y - 6));
  ctx.restore();

  return { x, y, width, height };
}

function drawCornerBox(x, y, width, height, corner) {
  ctx.beginPath();
  ctx.moveTo(x, y + corner);
  ctx.lineTo(x, y);
  ctx.lineTo(x + corner, y);
  ctx.moveTo(x + width - corner, y);
  ctx.lineTo(x + width, y);
  ctx.lineTo(x + width, y + corner);
  ctx.moveTo(x + width, y + height - corner);
  ctx.lineTo(x + width, y + height);
  ctx.lineTo(x + width - corner, y + height);
  ctx.moveTo(x + corner, y + height);
  ctx.lineTo(x, y + height);
  ctx.lineTo(x, y + height - corner);
  ctx.stroke();
}

function analyzeResult(results) {
  if (!results.multiFaceLandmarks?.length) {
    statusEl.textContent = "未检测到清晰面部。";
    activeVisionScores = zeroScores();
    activeFusedScores = fuseScores(activeVisionScores, currentVoiceScores);
    updateScores(activeFusedScores);
    updateQualityIndicators(null);
    maybeCaptureFieldFrame(false, null);
    return;
  }

  const now = performance.now();
  const landmarks = results.multiFaceLandmarks[0];
  const faceCount = results.multiFaceLandmarks.length;
  const features = extractFeatures(landmarks, now);

  if (!baseline) {
    baseline = averageFeatures([features]);
    baselineSamples = [features];
    refiningInitialBaseline = true;
    saveStoredObject(FACE_BASELINE_KEY, baseline);
    statusEl.textContent = "已捕捉主脸基线，正在实时分析。重新基线可校准当前人物。";
  } else if (refiningInitialBaseline && baselineSamples.length < 45) {
    baselineSamples.push(features);
    baseline = averageFeatures(baselineSamples);
    if (baselineSamples.length >= 45) {
      refiningInitialBaseline = false;
      saveStoredObject(FACE_BASELINE_KEY, baseline);
    }
  }

  if (statusEl.textContent === "未检测到清晰面部。") {
    statusEl.textContent = "正在实时分析。输出仅代表可能状态。";
  }
  if (faceCount > 1) {
    statusEl.textContent = `检测到 ${faceCount} 张脸，情绪数值以主脸为准。`;
  }

  recentFeatures.push(features);
  recentFeatures = recentFeatures.filter((item) => now - item.time < 1800);
  const visionScores = inferScores(features, baseline, recentFeatures);
  activeVisionScores = visionScores;
  activeFusedScores = fuseScores(visionScores, currentVoiceScores);
  updateScores(activeFusedScores);
  updateQualityIndicators(features);
  maybeCaptureFieldFrame(true, features);
}

function analyzeAudio() {
  if (!analyser) return;
  analyser.getFloatTimeDomainData(audioData);

  const level = getRms(audioData);
  const pitch = estimatePitch(audioData, audioContext.sampleRate);
  if (pitch > 0) {
    pitchBuffer.push(pitch);
    if (pitchBuffer.length > 30) pitchBuffer.shift();
  }
  const pitchAverage = pitchBuffer.length ? average(pitchBuffer) : 0;
  const pitchChange = pitch > 0 && pitchAverage > 0 ? Math.abs(pitch - pitchAverage) / pitchAverage : 0;
  const stress = clampScore(level * 420 + pitchChange * 120);
  smoothVoiceLevel = smoothVoiceLevel * 0.88 + level * 0.12;
  smoothPitch = pitch > 0 ? smoothPitch * 0.9 + pitch * 0.1 : smoothPitch * 0.96;
  smoothStress = smoothStress * 0.88 + stress * 0.12;

  currentVoiceFeatures = {
    level: smoothVoiceLevel,
    pitch: smoothPitch,
    pitchChange,
    stress: smoothStress,
  };

  if (!voiceBaseline && level > 0.004) {
    voiceBaselineSamples.push(currentVoiceFeatures);
    if (voiceBaselineSamples.length >= 50) {
      voiceBaseline = averageVoiceFeatures(voiceBaselineSamples);
      saveStoredObject(VOICE_BASELINE_KEY, voiceBaseline);
    }
  }

  currentVoiceScores = voiceBaseline ? inferVoiceScores(currentVoiceFeatures, voiceBaseline) : zeroScores();
  voiceLevelEl.textContent = `${Math.round(clampScore(smoothVoiceLevel * 900))}`;
  drawPitchBars(smoothPitch, smoothVoiceLevel);
  drawVoiceWave(audioData, smoothVoiceLevel);
  updateQualityIndicators();

  requestAnimationFrame(analyzeAudio);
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

  return {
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
  };
}

function averageFeatures(samples) {
  const keys = Object.keys(samples[0]).filter((key) => key !== "time");
  return keys.reduce((result, key) => {
    result[key] = samples.reduce((sum, item) => sum + item[key], 0) / samples.length;
    return result;
  }, {});
}

function inferScores(current, base, history) {
  const movement = history.length > 1 ? featureMovement(history) : 0;
  const eyeWiden = deadzone(current.eyeOpen - base.eyeOpen, 0.006);
  const eyeNarrow = deadzone(base.eyeOpen - current.eyeOpen, 0.003);
  const mouthOpenLift = deadzone(current.mouthOpen - base.mouthOpen, 0.005);
  const mouthWidthLift = deadzone(current.mouthWidth - base.mouthWidth, 0.006);
  const mouthNarrow = deadzone(base.mouthWidth - current.mouthWidth, 0.0035);
  const browAsymmetry = Math.abs(current.browLeft - current.browRight);
  const browDrop =
    deadzone(base.browLeft - current.browLeft, 0.0025) + deadzone(base.browRight - current.browRight, 0.0025);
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
  const angerEvidence = browDrop * 640 + eyeNarrow * 460 + mouthNarrow * 300 + browChange * 120 + movement * 70;
  const surpriseCombo = Math.min(eyeWiden * 620, mouthOpenLift * 420);
  const sadnessCombo = Math.min(frownLift * 640, browRaise * 260);

  return {
    happy: clampScore(smileLift * 820 + mouthWidthLift * 520 + mouthOpenLift * 70 - browDrop * 110),
    anger: clampScore(angerEvidence - smileLift * 120 - mouthOpenLift * 45),
    sadness: clampScore(sadnessCombo + frownLift * 360 + eyeNarrow * 80 + mouthNarrow * 80 - mouthWidthLift * 120),
    surprise: clampScore(surpriseCombo + eyeWiden * 240 + mouthOpenLift * 240 + browRaise * 170),
    contempt: clampScore(asymmetryLift * 880 + deadzone(browAsymmetry, 0.006) * 80 - current.headTurn * 28),
    disgust: clampScore(disgustCombo + lipRaise * 210 + noseChange * 180 + browChange * 75 + eyeNarrow * 55),
  };
}

function inferVoiceScores(current, base) {
  const levelLift = Math.max(0, current.level - base.level);
  const levelDrop = Math.max(0, base.level - current.level);
  const pitchLift = Math.max(0, current.pitch - base.pitch) / Math.max(1, base.pitch);
  const pitchDrop = Math.max(0, base.pitch - current.pitch) / Math.max(1, base.pitch);
  const stressLift = Math.max(0, current.stress - base.stress);

  return {
    happy: clampScore(levelLift * 900 + pitchLift * 80),
    anger: clampScore(levelLift * 1200 + pitchLift * 120 + stressLift * 0.8),
    sadness: clampScore(levelDrop * 850 + pitchDrop * 150),
    surprise: clampScore(levelLift * 850 + pitchLift * 180 + stressLift * 0.65),
    contempt: clampScore(pitchDrop * 80 + stressLift * 0.25),
    disgust: clampScore(stressLift * 0.45 + pitchDrop * 110),
  };
}

function fuseScores(visionScores, voiceScores) {
  const voiceWeight = 0.28;
  const fused = {};
  for (const key of Object.keys(visionScores)) {
    fused[key] = clampScore(visionScores[key] * (1 - voiceWeight) + voiceScores[key] * voiceWeight);
  }
  return fused;
}

function featureMovement(history) {
  let total = 0;
  for (let index = 1; index < history.length; index += 1) {
    total += Math.abs(history[index].mouthOpen - history[index - 1].mouthOpen);
    total += Math.abs(history[index].mouthWidth - history[index - 1].mouthWidth);
    total += Math.abs(history[index].eyeOpen - history[index - 1].eyeOpen);
    total += Math.abs(history[index].headTurn - history[index - 1].headTurn);
  }
  return total / history.length;
}

function updateScores(nextScores) {
  const alpha = 0.18;
  for (const key of Object.keys(smoothedScores)) {
    smoothedScores[key] = smoothedScores[key] * (1 - alpha) + nextScores[key] * alpha;
  }

  const labels = {
    happy: "开心",
    anger: "愤怒",
    sadness: "伤心",
    surprise: "吃惊",
    contempt: "鄙夷",
    disgust: "厌恶",
  };
  const rankedScores = Object.entries(smoothedScores).sort((a, b) => b[1] - a[1]);
  const [topKey, topScore] = rankedScores[0];
  const secondScore = rankedScores[1]?.[1] || 0;
  const confident = topScore > 42 || (topScore > 28 && topScore - secondScore >= 10);
  mainStateEl.textContent = confident ? `可能${labels[topKey]}` : topScore > 18 ? "状态不确定" : "状态平稳";
  mainScoreEl.textContent = `${Math.round(topScore)}`;
  renderTopEmotion(topEmotionA, rankedScores[0], labels);
  renderTopEmotion(topEmotionB, rankedScores[1], labels);
  positionFloatingHud(lastPrimaryFaceBox);
}

function renderTopEmotion(element, scoreEntry, labels) {
  if (!scoreEntry) return;
  const [key, score] = scoreEntry;
  element.className = `emotion-readout emotion-${key}`;
  element.querySelector("label").textContent = labels[key];
  element.querySelector("strong").textContent = `${Math.round(score)}`;
}

function toggleFieldRecording() {
  if (fieldRecording) {
    stopFieldRecording();
    return;
  }

  fieldSession = {
    id: `field-${new Date().toISOString().replace(/[:.]/g, "-")}`,
    startedAt: new Date().toISOString(),
    note: fieldNote.value.trim(),
    cameraFacing,
    frames: [],
  };
  fieldRecording = true;
  fieldPaused = false;
  lastFrameCapturedAt = 0;
  fieldRecordButton.textContent = "结束";
  fieldPauseButton.disabled = false;
  fieldPauseButton.textContent = "暂停";
  fieldExportButton.disabled = true;
  updateFieldFrameCount();
  statusEl.textContent = "户外采集中。只保存结构化特征，不保存原始音视频。";
}

function stopFieldRecording() {
  fieldSession.endedAt = new Date().toISOString();
  fieldRecording = false;
  fieldPaused = false;
  fieldRecordButton.textContent = "采集";
  fieldPauseButton.disabled = true;
  fieldPauseButton.textContent = "暂停";
  fieldExportButton.disabled = fieldSession.frames.length === 0;
  statusEl.textContent = `户外采集已结束，共 ${fieldSession.frames.length} 帧，可导出 V2 结构化数据。`;
}

function toggleFieldPause() {
  if (!fieldSession) return;
  fieldPaused = !fieldPaused;
  fieldPauseButton.textContent = fieldPaused ? "继续" : "暂停";
  statusEl.textContent = fieldPaused ? "户外采集已暂停。" : "户外采集继续。";
}

function maybeCaptureFieldFrame(faceDetected, features) {
  if (!fieldSession || !fieldRecording || fieldPaused) return;
  const now = performance.now();
  if (now - lastFrameCapturedAt < 500) return;
  lastFrameCapturedAt = now;

  const frame = {
    frameIndex: fieldSession.frames.length,
    timeMs: Math.round(now),
    faceDetected,
    features: faceDetected ? roundObject(features, 6, ["time"]) : null,
    audio: roundObject(currentVoiceFeatures, 6),
    scores: normalizeScores(activeFusedScores),
    visualScores: normalizeScores(activeVisionScores),
    audioScores: normalizeScores(currentVoiceScores),
    quality: { ...lastQuality },
    landmarks: null,
  };
  fieldSession.frames.push(frame);
  updateFieldFrameCount();
}

function updateFieldFrameCount() {
  const count = fieldSession?.frames.length || 0;
  fieldFrameCount.textContent = `${count} 帧`;
}

function updateQualityIndicators(features = undefined) {
  if (features !== undefined) {
    lastQuality.face = features ? evaluateFaceQuality(features) : { level: "bad", text: "人脸 无" };
    lastQuality.light = features ? evaluateLightQuality() : { level: "bad", text: "光照 --" };
  }
  lastQuality.audio = evaluateAudioQuality();

  renderQuality(faceQualityEl, lastQuality.face || { level: "bad", text: "人脸 --" });
  renderQuality(audioQualityEl, lastQuality.audio);
  renderQuality(lightQualityEl, lastQuality.light || { level: "bad", text: "光照 --" });
}

function renderQuality(element, quality) {
  element.textContent = quality.text;
  element.className = quality.level === "good" ? "is-good" : quality.level === "warn" ? "is-warn" : "is-bad";
}

function evaluateFaceQuality(features) {
  if (features.headTurn > 0.18 || features.gazeBalance > 0.09) {
    return { level: "warn", text: "人脸 偏转" };
  }
  if (features.eyeOpen < 0.018 || features.mouthWidth < 0.18) {
    return { level: "warn", text: "人脸 不稳" };
  }
  return { level: "good", text: "人脸 好" };
}

function evaluateAudioQuality() {
  const level = currentVoiceFeatures.level;
  if (level < 0.004) return { level: "warn", text: "音频 弱" };
  if (level > 0.08 || currentVoiceFeatures.stress > 55) return { level: "warn", text: "音频 嘈" };
  return { level: "good", text: "音频 好" };
}

function evaluateLightQuality() {
  if (!video.videoWidth || !video.videoHeight) return { level: "bad", text: "光照 --" };
  const sampleWidth = 96;
  const sampleHeight = 96;
  if (!lightSampleCanvas) {
    lightSampleCanvas = document.createElement("canvas");
    lightSampleCanvas.width = sampleWidth;
    lightSampleCanvas.height = sampleHeight;
  }

  const sampleCtx = lightSampleCanvas.getContext("2d", { willReadFrequently: true });
  const sourceSize = Math.min(video.videoWidth, video.videoHeight) * 0.45;
  const sourceX = (video.videoWidth - sourceSize) / 2;
  const sourceY = (video.videoHeight - sourceSize) / 2;
  try {
    sampleCtx.drawImage(video, sourceX, sourceY, sourceSize, sourceSize, 0, 0, sampleWidth, sampleHeight);
    const { data } = sampleCtx.getImageData(0, 0, sampleWidth, sampleHeight);
    let sum = 0;
    for (let index = 0; index < data.length; index += 16) {
      sum += (data[index] + data[index + 1] + data[index + 2]) / 3;
    }
    const averageLight = sum / (data.length / 16);
    if (averageLight < 45) return { level: "warn", text: "光照 暗" };
    if (averageLight > 218) return { level: "warn", text: "光照 强" };
    return { level: "good", text: "光照 好" };
  } catch (error) {
    return { level: "bad", text: "光照 --" };
  }
}

function exportFieldSession() {
  if (!fieldSession?.frames.length) return;
  const payload = buildFieldV2Payload(fieldSession);
  downloadJson(payload, `${fieldSession.id}.v2.json`);
}

function buildFieldV2Payload(session) {
  const total = session.frames.length;
  const faceFrames = session.frames.filter((frame) => frame.faceDetected).length;
  const audioFrames = session.frames.filter((frame) => frame.audio?.level > 0.004).length;
  const qualityLevel = getSessionQuality(total, faceFrames, audioFrames);
  const durationMs = session.endedAt
    ? new Date(session.endedAt).getTime() - new Date(session.startedAt).getTime()
    : null;

  return {
    version: "2.0.0",
    createdAt: new Date().toISOString(),
    metadata: {
      project: "AI Glasses Emotion Database",
      storagePolicy: {
        rawVideoStored: false,
        rawAudioStored: false,
        rawImageStored: false,
        featureOnly: true,
        notes: "Outdoor mode exports structured realtime features only.",
      },
      targetEmotions: TARGET_EMOTIONS,
      schemaNotes: "Generated by the mobile outdoor collection mode.",
    },
    sources: [
      {
        sourceId: "self-collection-phone-outdoor",
        sourceType: "self_collected",
        sourceName: "Phone outdoor prototype collection",
        license: {
          name: "private_research",
          researchOnly: true,
          commercialUseAllowed: false,
          redistributionAllowed: false,
          derivedDataRestrictions: "Private prototype data.",
        },
        notes: "No raw media is stored.",
      },
    ],
    clips: [
      {
        clipId: session.id,
        sourceId: "self-collection-phone-outdoor",
        createdAt: session.startedAt,
        sourceRef: {
          externalId: "",
          fileName: "",
          datasetSplit: "unknown",
          fold: null,
          sourceNote: session.note,
        },
        scene: {
          scenario: "DailyLife",
          sceneType: "outdoor_realtime",
          sourceGenre: "self_collected",
          sourceContext: session.note,
          locationType: "outdoor",
          lighting: inferLighting(session.frames),
          noiseLevel: inferNoiseLevel(session.frames),
          crowdLevel: "unknown",
        },
        device: {
          deviceType: "phone",
          deviceName: navigator.userAgent,
          cameraFps: null,
          audioSampleRate: audioContext?.sampleRate || null,
          processingDevice: "phone",
          captureMode: "realtime_camera",
        },
        subject: {
          subjectId: "unknown",
          isActor: null,
          isKnownPerson: null,
          notes: "",
        },
        quality: {
          trainable: qualityLevel !== "bad",
          faceRate: round(faceFrames / Math.max(1, total), 4),
          audioRate: round(audioFrames / Math.max(1, total), 4),
          validFrameCount: faceFrames,
          totalFrameCount: total,
          labelConfidence: null,
          agreement: null,
          genuineness: null,
          uncertain: qualityLevel !== "good",
          mixedEmotion: hasMixedScores(session.frames),
          nonFace: faceFrames === 0,
          hasAudio: audioFrames > 0,
          hasVisual: faceFrames > 0,
          qualityLevel,
        },
        labels: {
          target: averageScoreLabels(session.frames),
          auxiliary: {
            neutral: estimateNeutral(session.frames),
            calm: 0,
            fear: 0,
            anxiety: 0,
            helplessness: 0,
            disappointment: 0,
            repression: 0,
            unknown: qualityLevel === "bad" ? 1 : 0,
          },
          valenceArousal: estimateValenceArousal(session.frames),
          sourceLabel: "",
          sourceDistribution: {},
        },
        clipFeatures: {
          sampledFrames: total,
          durationMs,
          visualStats: summarizeFrameFeatures(session.frames, "features"),
          audioStats: summarizeFrameFeatures(session.frames, "audio"),
          scoreStats: summarizeScores(session.frames),
          sceneStats: summarizeQuality(session.frames),
        },
        frames: session.frames.map((frame) => ({
          frameIndex: frame.frameIndex,
          timeMs: frame.timeMs,
          faceDetected: frame.faceDetected,
          features: frame.features,
          audio: frame.audio,
          scores: frame.scores,
          landmarks: null,
        })),
        events: [],
        notes: session.note,
      },
    ],
  };
}

function getSessionQuality(total, faceFrames, audioFrames) {
  const faceRate = faceFrames / Math.max(1, total);
  const audioRate = audioFrames / Math.max(1, total);
  if (total < 12 || faceRate < 0.55) return "bad";
  if (faceRate < 0.75 || audioRate < 0.2) return "review";
  return "good";
}

function inferLighting(frames) {
  const labels = frames.map((frame) => frame.quality?.light?.text || "");
  if (labels.filter((label) => label.includes("暗")).length > frames.length * 0.35) return "dim";
  if (labels.filter((label) => label.includes("强")).length > frames.length * 0.35) return "bright";
  return frames.length ? "normal" : "unknown";
}

function inferNoiseLevel(frames) {
  const noisyCount = frames.filter((frame) => frame.quality?.audio?.text?.includes("嘈")).length;
  const weakCount = frames.filter((frame) => frame.quality?.audio?.text?.includes("弱")).length;
  if (noisyCount > frames.length * 0.35) return "noisy";
  if (weakCount > frames.length * 0.6) return "quiet";
  return frames.length ? "normal" : "unknown";
}

function hasMixedScores(frames) {
  return frames.some((frame) => {
    const scores = Object.values(frame.scores || {}).sort((a, b) => b - a);
    return scores[0] > 0.25 && scores[1] > 0.18;
  });
}

function averageScoreLabels(frames) {
  const result = {};
  for (const key of TARGET_EMOTIONS) {
    result[key] = round(average(frames.map((frame) => frame.scores?.[key] || 0)), 4);
  }
  return result;
}

function estimateNeutral(frames) {
  const peakAverage = average(frames.map((frame) => Math.max(...Object.values(frame.scores || zeroScores()))));
  return round(Math.max(0, Math.min(1, 1 - peakAverage * 1.35)), 4);
}

function estimateValenceArousal(frames) {
  const scores = averageScoreLabels(frames);
  const valence = scores.happy * 0.9 - scores.anger * 0.6 - scores.sadness * 0.7 - scores.disgust * 0.45 - scores.contempt * 0.35;
  const arousal = scores.anger * 0.7 + scores.surprise * 0.8 + scores.happy * 0.35 + scores.disgust * 0.35 - scores.sadness * 0.25;
  return {
    valence: round(Math.max(-1, Math.min(1, valence)), 4),
    arousal: round(Math.max(-1, Math.min(1, arousal)), 4),
  };
}

function summarizeFrameFeatures(frames, field) {
  const keys = new Set();
  frames.forEach((frame) => {
    Object.keys(frame[field] || {}).forEach((key) => keys.add(key));
  });

  const summary = {};
  keys.forEach((key) => {
    const values = frames.map((frame) => Number(frame[field]?.[key])).filter(Number.isFinite);
    if (!values.length) return;
    summary[key] = {
      mean: round(average(values), 6),
      min: round(Math.min(...values), 6),
      max: round(Math.max(...values), 6),
    };
  });
  return summary;
}

function summarizeScores(frames) {
  const summary = {};
  for (const key of TARGET_EMOTIONS) {
    const values = frames.map((frame) => Number(frame.scores?.[key] || 0));
    summary[key] = {
      mean: round(average(values), 4),
      max: round(Math.max(...values, 0), 4),
    };
  }
  return summary;
}

function summarizeQuality(frames) {
  const countByText = (field) =>
    frames.reduce((result, frame) => {
      const text = frame.quality?.[field]?.text || "unknown";
      result[text] = (result[text] || 0) + 1;
      return result;
    }, {});

  return {
    face: countByText("face"),
    audio: countByText("audio"),
    light: countByText("light"),
  };
}

function normalizeScores(scores) {
  const result = {};
  for (const key of TARGET_EMOTIONS) {
    result[key] = round(clampScore(Number(scores?.[key] || 0)) / 100, 4);
  }
  return result;
}

function roundObject(source, digits, skipKeys = []) {
  if (!source) return null;
  const skip = new Set(skipKeys);
  return Object.fromEntries(
    Object.entries(source)
      .filter(([key, value]) => !skip.has(key) && Number.isFinite(Number(value)))
      .map(([key, value]) => [key, round(Number(value), digits)])
  );
}

function downloadJson(payload, filename) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function round(value, digits = 4) {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}

function drawPitchBars(pitch, level) {
  const normalizedPitch = pitch > 0 ? Math.max(0, Math.min(1, (pitch - 75) / 345)) : 0;
  const levelBoost = Math.max(0.08, Math.min(1, level * 28));
  pitchBars.forEach((bar, index) => {
    const phase = Math.sin(normalizedPitch * Math.PI * 2 + index * 0.85) * 0.5 + 0.5;
    const height = 4 + phase * 16 * levelBoost;
    bar.style.height = `${height}px`;
    bar.style.opacity = `${level > 0.004 ? 0.28 + levelBoost * 0.72 : 0.16}`;
  });
}

function drawVoiceWave(buffer, level) {
  const width = voiceWave.width;
  const height = voiceWave.height;
  voiceWaveCtx.clearRect(0, 0, width, height);
  voiceWaveCtx.lineWidth = 2.2;
  voiceWaveCtx.strokeStyle = level > 0.006 ? "rgba(85, 215, 255, 0.98)" : "rgba(85, 215, 255, 0.35)";
  voiceWaveCtx.shadowColor = "rgba(85, 215, 255, 0.75)";
  voiceWaveCtx.shadowBlur = 5;
  voiceWaveCtx.beginPath();

  const sampleCount = smoothWave.length;
  const step = Math.max(1, Math.floor(buffer.length / sampleCount));
  for (let index = 0; index < sampleCount; index += 1) {
    const raw = buffer[index * step] || 0;
    smoothWave[index] = smoothWave[index] * 0.72 + raw * 0.28;
    const amplified = Math.max(-1, Math.min(1, smoothWave[index] * 5.5));
    const x = (index / Math.max(1, sampleCount - 1)) * width;
    const y = height / 2 - amplified * (height * 0.42);
    if (index === 0) {
      voiceWaveCtx.moveTo(x, y);
    } else {
      voiceWaveCtx.lineTo(x, y);
    }
  }

  voiceWaveCtx.stroke();
  voiceWaveCtx.shadowBlur = 0;
}

function positionFloatingHud(box) {
  if (!floatingHud) return;
  if (!box) {
    floatingHud.classList.remove("is-visible");
    return;
  }

  const margin = 8;
  const hudWidth = floatingHud.offsetWidth || 154;
  const hudHeight = floatingHud.offsetHeight || 48;
  const dashboardTop = getDashboardTop();
  let x = box.x + (box.width - hudWidth) / 2;
  let y = box.y - hudHeight - 10;

  if (y < margin + 86) {
    y = box.y + box.height + 10;
  }
  if (y + hudHeight > dashboardTop - 8) {
    y = Math.max(margin + 86, box.y - hudHeight - 10);
  }

  x = Math.max(margin, Math.min(overlay.width - hudWidth - margin, x));
  y = Math.max(margin, Math.min(dashboardTop - hudHeight - 8, y));

  floatingHud.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  floatingHud.classList.add("is-visible");
}

function updateVideoBackdrop() {
  if (!videoBackdrop || !video.videoWidth || !video.videoHeight || backdropFramePending) return;
  backdropFramePending = true;
  requestAnimationFrame(() => {
    backdropFramePending = false;
    const width = videoBackdrop.width;
    const height = videoBackdrop.height;
    if (!width || !height) return;
    const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
    const drawWidth = video.videoWidth * scale;
    const drawHeight = video.videoHeight * scale;
    const x = (width - drawWidth) / 2;
    const y = (height - drawHeight) / 2;
    backdropCtx.clearRect(0, 0, width, height);
    try {
      backdropCtx.drawImage(video, x, y, drawWidth, drawHeight);
    } catch (error) {
      // Some browsers block drawing during the first camera frames.
    }
  });
}

function getDashboardTop() {
  const rect = stage.getBoundingClientRect();
  const dashboard = document.querySelector(".dashboard");
  const dashboardRect = dashboard?.getBoundingClientRect();
  return dashboardRect ? dashboardRect.top - rect.top : overlay.height - 180;
}

function updateCameraButton() {
  const label = switchCameraButton?.querySelector("em");
  if (!label) return;
  const targetLabel = cameraFacing === "user" ? "后摄" : "前摄";
  label.textContent = targetLabel;
  switchCameraButton.title = cameraFacing === "user" ? "切换到后置摄像头" : "切换到前置摄像头";
  switchCameraButton.setAttribute("aria-label", switchCameraButton.title);
}

function loadStoredObject(key) {
  try {
    const raw = window.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.warn(`Cannot read ${key}`, error);
    return null;
  }
}

function saveStoredObject(key, value) {
  try {
    window.localStorage?.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`Cannot save ${key}`, error);
  }
}

function clearStoredObject(key) {
  try {
    window.localStorage?.removeItem(key);
  } catch (error) {
    console.warn(`Cannot clear ${key}`, error);
  }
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
  throw new Error("面部模型资源加载失败。请换一个手机网络，或告诉我继续改成本地离线资源版。");
}

function withTimeout(promise, timeoutMs, message = "网络请求超时") {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(message)), timeoutMs);
    }),
  ]);
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
}

function getRms(buffer) {
  let sum = 0;
  for (let index = 0; index < buffer.length; index += 1) {
    sum += buffer[index] * buffer[index];
  }
  return Math.sqrt(sum / buffer.length);
}

function estimatePitch(buffer, sampleRate) {
  const rms = getRms(buffer);
  if (rms < 0.01) return 0;

  let bestOffset = -1;
  let bestCorrelation = 0;
  const minOffset = Math.floor(sampleRate / 420);
  const maxOffset = Math.floor(sampleRate / 75);

  for (let offset = minOffset; offset <= maxOffset; offset += 1) {
    let correlation = 0;
    for (let index = 0; index < buffer.length - offset; index += 1) {
      correlation += buffer[index] * buffer[index + offset];
    }
    correlation /= buffer.length - offset;

    if (correlation > bestCorrelation) {
      bestCorrelation = correlation;
      bestOffset = offset;
    }
  }

  if (bestCorrelation < 0.002 || bestOffset <= 0) return 0;
  return sampleRate / bestOffset;
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function averageVoiceFeatures(samples) {
  return {
    level: average(samples.map((sample) => sample.level)),
    pitch: average(samples.map((sample) => sample.pitch).filter(Boolean)),
    pitchChange: average(samples.map((sample) => sample.pitchChange)),
    stress: average(samples.map((sample) => sample.stress)),
  };
}

function clampScore(value) {
  return Math.max(0, Math.min(100, value));
}

function deadzone(value, threshold) {
  return Math.max(0, value - threshold);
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
