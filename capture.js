const captureVideo = document.querySelector("#captureVideo");
const captureCanvas = document.querySelector("#captureCanvas");
const ctx = captureCanvas.getContext("2d");
const emptyState = document.querySelector("#emptyState");
const sourceNote = document.querySelector("#sourceNote");
const scenario = document.querySelector("#scenario");
const sceneType = document.querySelector("#sceneType");
const sourceGenre = document.querySelector("#sourceGenre");
const sourceContext = document.querySelector("#sourceContext");
const locationType = document.querySelector("#locationType");
const lighting = document.querySelector("#lighting");
const noiseLevel = document.querySelector("#noiseLevel");
const crowdLevel = document.querySelector("#crowdLevel");
const deviceType = document.querySelector("#deviceType");
const deviceName = document.querySelector("#deviceName");
const processingDevice = document.querySelector("#processingDevice");
const captureMode = document.querySelector("#captureMode");
const subjectId = document.querySelector("#subjectId");
const subjectNotes = document.querySelector("#subjectNotes");
const sampleRate = document.querySelector("#sampleRate");
const saveLandmarks = document.querySelector("#saveLandmarks");
const startCapture = document.querySelector("#startCapture");
const stopCapture = document.querySelector("#stopCapture");
const exportJson = document.querySelector("#exportJson");
const exportV2Json = document.querySelector("#exportV2Json");
const exportCsv = document.querySelector("#exportCsv");
const clearDb = document.querySelector("#clearDb");
const applyIndoorPreset = document.querySelector("#applyIndoorPreset");
const applyOutdoorPreset = document.querySelector("#applyOutdoorPreset");
const statusEl = document.querySelector("#status");
const sessionFramesEl = document.querySelector("#sessionFrames");
const faceFramesEl = document.querySelector("#faceFrames");
const dbCountEl = document.querySelector("#dbCount");
const audioStateEl = document.querySelector("#audioState");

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

let db;
let faceMesh;
let captureStream;
let audioContext;
let analyser;
let audioData;
let pitchBuffer = [];
let running = false;
let sessionId = "";
let baselineSamples = [];
let baseline = null;
let audioBaselineSamples = [];
let audioBaseline = null;
let sessionFrames = 0;
let faceFrames = 0;
let nextFrameAt = 0;
let sessionStartedAt = "";
let sessionStartTimeMs = 0;
let sessionMeta = null;

startCapture.addEventListener("click", beginCapture);
stopCapture.addEventListener("click", endCapture);
exportJson.addEventListener("click", () => exportDatabase("json"));
exportV2Json.addEventListener("click", () => exportDatabase("v2json"));
exportCsv.addEventListener("click", () => exportDatabase("csv"));
clearDb.addEventListener("click", clearDatabase);
applyIndoorPreset.addEventListener("click", applyIndoorCapturePreset);
applyOutdoorPreset.addEventListener("click", applyOutdoorCapturePreset);

openDb().then((database) => {
  db = database;
  refreshDbCount();
});

async function beginCapture() {
  startCapture.disabled = true;
  try {
    await loadFaceMesh();

    sessionId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    sessionStartedAt = new Date().toISOString();
    sessionStartTimeMs = 0;
    sessionMeta = getCaptureMeta();
    captureStream = await openCaptureStream(sessionMeta);
    sessionFrames = 0;
    faceFrames = 0;
    baselineSamples = [];
    baseline = null;
    audioBaselineSamples = [];
    audioBaseline = null;
    pitchBuffer = [];
    updateSessionStats();

    captureVideo.srcObject = captureStream;
    emptyState.style.display = "none";
    await captureVideo.play();
    setupAudio(captureStream);
    sessionMeta.device.audioSampleRate = audioContext?.sampleRate || null;
    captureStream.getTracks().forEach((track) => {
      track.addEventListener("ended", () => {
        if (running) endCapture();
      });
    });

    running = true;
    nextFrameAt = 0;
    statusEl.textContent =
      sessionMeta.scene.locationType === "outdoor"
        ? "户外采集进行中。注意保存场景、光照、噪声和人群信息。"
        : "正在采集。请播放视频或保持摄像头画面中有人脸。";
    requestAnimationFrame(captureLoop);
  } catch (error) {
    console.error(error);
    stopCurrentStream();
    closeAudioContext();
    statusEl.textContent = `启动失败：${error.message || error}`;
    startCapture.disabled = false;
  }
}

function endCapture() {
  running = false;
  startCapture.disabled = false;
  stopCurrentStream();
  closeAudioContext();
  statusEl.textContent = `已停止。本次保存 ${sessionFrames} 帧，其中 ${faceFrames} 帧检测到人脸。`;
}

function stopCurrentStream() {
  if (!captureStream) return;
  captureStream.getTracks().forEach((track) => track.stop());
  captureStream = null;
}

function closeAudioContext() {
  analyser = null;
  audioData = null;
  if (audioContext) {
    audioContext.close?.();
    audioContext = null;
  }
  audioStateEl.textContent = "未接入";
}

async function openCaptureStream(meta) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("当前浏览器不支持摄像头或屏幕采集，请用 Chrome、Edge 或 Safari 打开 HTTPS 地址。");
  }

  if (meta.device.captureMode === "realtime_camera") {
    return navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: "environment" },
        frameRate: { ideal: 30 },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  }

  if (!navigator.mediaDevices.getDisplayMedia) {
    throw new Error("当前浏览器不支持屏幕采集。户外测试请切换到“户外预设”，使用实时摄像头采集。");
  }

  return navigator.mediaDevices.getDisplayMedia({
    video: {
      frameRate: { ideal: 30 },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });
}

async function captureLoop(now) {
  if (!running) return;
  const fps = Number(sampleRate.value);
  if (now >= nextFrameAt) {
    nextFrameAt = now + 1000 / fps;
    await processFrame(now);
  }
  requestAnimationFrame(captureLoop);
}

async function processFrame(now) {
  resizeCanvas();
  if (!sessionStartTimeMs) sessionStartTimeMs = now;
  const results = await estimateFace(captureVideo);
  const audioFeatures = getAudioFeatures();
  const audioScores = audioBaseline ? inferAudioScores(audioFeatures, audioBaseline) : zeroScores();
  drawResults(results);

  sessionFrames += 1;
  let row = {
    id: `${sessionId}-${sessionFrames}`,
    sessionId,
    sessionStartedAt,
    sessionStartTimeMs: Math.round(sessionStartTimeMs),
    createdAt: new Date().toISOString(),
    timeMs: Math.round(now),
    sourceNote: sourceNote.value.trim(),
    meta: sessionMeta || getCaptureMeta(),
    faceDetected: false,
    scores: audioScores,
    visualScores: zeroScores(),
    audioScores,
    features: null,
    audio: audioFeatures,
    landmarks: null,
  };

  if (results.multiFaceLandmarks?.length) {
    faceFrames += 1;
    const landmarks = results.multiFaceLandmarks[0];
    const features = extractFeatures(landmarks, now);

    if (!baseline && baselineSamples.length < 20) {
      baselineSamples.push(features);
      if (baselineSamples.length === 20) {
        baseline = averageFeatures(baselineSamples);
      }
    }

    const visualScores = baseline ? inferScores(features, baseline) : zeroScores();
    row = {
      ...row,
      faceDetected: true,
      scores: fuseScores(visualScores, audioScores),
      visualScores,
      features,
      landmarks: saveLandmarks.checked
        ? landmarks.map((point) => ({
            x: Number(point.x.toFixed(6)),
            y: Number(point.y.toFixed(6)),
            z: Number((point.z || 0).toFixed(6)),
          }))
        : null,
    };
  }

  if (!audioBaseline && audioFeatures.level > 0.004) {
    audioBaselineSamples.push(audioFeatures);
    if (audioBaselineSamples.length >= 20) {
      audioBaseline = averageAudioFeatures(audioBaselineSamples);
    }
  }

  updateScores(row.scores);
  await addRow(row);
  updateSessionStats();
  refreshDbCount();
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

function setupAudio(stream) {
  const audioTracks = stream.getAudioTracks();
  if (!audioTracks.length) {
    audioStateEl.textContent = "无音频";
    return;
  }

  audioContext = new (window.AudioContext || window.webkitAudioContext)();
  const source = audioContext.createMediaStreamSource(stream);
  analyser = audioContext.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.72;
  audioData = new Float32Array(analyser.fftSize);
  source.connect(analyser);
  audioStateEl.textContent = "已接入";
}

function getAudioFeatures() {
  if (!analyser) {
    return {
      level: 0,
      pitch: 0,
      pitchChange: 0,
      stress: 0,
    };
  }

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

  return {
    level: Number(level.toFixed(6)),
    pitch: Number(pitch.toFixed(2)),
    pitchChange: Number(pitchChange.toFixed(6)),
    stress: Number(stress.toFixed(2)),
  };
}

function drawResults(results) {
  ctx.clearRect(0, 0, captureCanvas.width, captureCanvas.height);
  if (!results.multiFaceLandmarks?.length) return;

  const landmarks = results.multiFaceLandmarks[0];
  drawConnectors(ctx, landmarks, FACEMESH_TESSELATION, {
    color: "rgba(69, 212, 131, 0.20)",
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
  const angerEvidence = browDrop * 640 + eyeNarrow * 460 + mouthNarrow * 300 + browChange * 120;
  const surpriseCombo = Math.min(eyeWiden * 620, mouthOpenLift * 420);
  const sadnessCombo = Math.min(frownLift * 640, browRaise * 260);

  return {
    happy: Math.round(clampScore(smileLift * 820 + mouthWidthLift * 520 + mouthOpenLift * 70 - browDrop * 110)),
    anger: Math.round(clampScore(angerEvidence - smileLift * 120 - mouthOpenLift * 45)),
    sadness: Math.round(clampScore(sadnessCombo + frownLift * 360 + eyeNarrow * 80 + mouthNarrow * 80 - mouthWidthLift * 120)),
    surprise: Math.round(clampScore(surpriseCombo + eyeWiden * 240 + mouthOpenLift * 240 + browRaise * 170)),
    contempt: Math.round(clampScore(asymmetryLift * 880 + deadzone(browAsymmetry, 0.006) * 80 - current.headTurn * 28)),
    disgust: Math.round(clampScore(disgustCombo + lipRaise * 210 + noseChange * 180 + browChange * 75 + eyeNarrow * 55)),
  };
}

function inferAudioScores(current, base) {
  const levelLift = Math.max(0, current.level - base.level);
  const levelDrop = Math.max(0, base.level - current.level);
  const pitchLift = Math.max(0, current.pitch - base.pitch) / Math.max(1, base.pitch);
  const pitchDrop = Math.max(0, base.pitch - current.pitch) / Math.max(1, base.pitch);
  const stressLift = Math.max(0, current.stress - base.stress);

  return {
    happy: Math.round(clampScore(levelLift * 900 + pitchLift * 80)),
    anger: Math.round(clampScore(levelLift * 1200 + pitchLift * 120 + stressLift * 0.8)),
    sadness: Math.round(clampScore(levelDrop * 850 + pitchDrop * 150)),
    surprise: Math.round(clampScore(levelLift * 850 + pitchLift * 180 + stressLift * 0.65)),
    contempt: Math.round(clampScore(pitchDrop * 80 + stressLift * 0.25)),
    disgust: Math.round(clampScore(stressLift * 0.45 + pitchDrop * 110)),
  };
}

function fuseScores(visualScores, audioScores) {
  const audioWeight = 0.28;
  const fused = {};
  for (const key of Object.keys(visualScores)) {
    fused[key] = Math.round(clampScore(visualScores[key] * (1 - audioWeight) + audioScores[key] * audioWeight));
  }
  return fused;
}

function updateScores(scores) {
  for (const [key, value] of Object.entries(scores)) {
    scoreEls[key].textContent = value;
  }
}

function applyIndoorCapturePreset() {
  scenario.value = "Drama";
  sceneType.value = "dialogue";
  sourceGenre.value = "tv_drama";
  locationType.value = "indoor";
  lighting.value = "normal";
  noiseLevel.value = "normal";
  crowdLevel.value = "few";
  deviceType.value = "screen_capture";
  processingDevice.value = "desktop";
  captureMode.value = "screen_capture";
  if (!sourceContext.value.trim()) {
    sourceContext.value = "indoor video clip";
  }
  statusEl.textContent = "已应用室内/影视采集预设。";
}

function applyOutdoorCapturePreset() {
  scenario.value = "Outdoor";
  sceneType.value = "walking";
  sourceGenre.value = "self_collected";
  locationType.value = "outdoor";
  lighting.value = "normal";
  noiseLevel.value = "noisy";
  crowdLevel.value = "few";
  deviceType.value = "phone";
  processingDevice.value = "phone";
  captureMode.value = "realtime_camera";
  if (!sourceContext.value.trim()) {
    sourceContext.value = "outdoor collection";
  }
  if (!deviceName.value.trim()) {
    deviceName.value = "phone prototype";
  }
  statusEl.textContent = "已应用户外采集预设。";
}

function getCaptureMeta() {
  const fps = Number(sampleRate.value);
  const audioSampleRate = audioContext?.sampleRate || null;
  return {
    sourceId: makeSourceId(sourceGenre.value || "self_collected"),
    sourceName: sourceNote.value.trim() || `${sourceGenre.value || "self_collected"} collection`,
    scene: {
      scenario: scenario.value,
      sceneType: sceneType.value,
      sourceGenre: sourceGenre.value,
      sourceContext: sourceContext.value.trim(),
      locationType: locationType.value,
      lighting: lighting.value,
      noiseLevel: noiseLevel.value,
      crowdLevel: crowdLevel.value,
    },
    device: {
      deviceType: deviceType.value,
      deviceName: deviceName.value.trim() || deviceType.value,
      cameraFps: fps,
      audioSampleRate,
      processingDevice: processingDevice.value,
      captureMode: captureMode.value,
    },
    subject: {
      subjectId: subjectId.value.trim() || "unknown",
      actorId: "",
      gender: "",
      ageRange: "",
      raceEthnicity: "",
      isActor: null,
      isKnownPerson: null,
      notes: subjectNotes.value.trim(),
    },
    sourceNote: sourceNote.value.trim(),
  };
}

function buildV2Database(rows) {
  const sortedRows = [...rows].sort((a, b) => {
    if (a.sessionStartedAt !== b.sessionStartedAt) {
      return String(a.sessionStartedAt || "").localeCompare(String(b.sessionStartedAt || ""));
    }
    return (a.timeMs || 0) - (b.timeMs || 0);
  });
  const rowsBySession = groupBy(sortedRows, (row) => row.sessionId || "unknown-session");
  const clips = Object.entries(rowsBySession).map(([clipSessionId, clipRows]) => buildV2Clip(clipSessionId, clipRows));
  const sources = buildV2Sources(clips);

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
        notes: "Only structured features and labels are stored. This export was generated by capture.html.",
      },
      targetEmotions: ["happy", "anger", "sadness", "surprise", "contempt", "disgust"],
      schemaNotes: "V2 export from AIGALSS structured capture rows.",
    },
    sources,
    clips,
  };
}

function buildV2Sources(clips) {
  const sourceMap = new Map();
  for (const clip of clips) {
    if (sourceMap.has(clip.sourceId)) continue;
    sourceMap.set(clip.sourceId, {
      sourceId: clip.sourceId,
      sourceType: inferSourceType(clip.scene?.sourceGenre),
      sourceName: clip.sourceRef?.sourceNote || clip.scene?.sourceGenre || "AIGALSS collection",
      license: {
        name: "private_research",
        researchOnly: true,
        commercialUseAllowed: false,
        redistributionAllowed: false,
        derivedDataRestrictions: "No raw media is stored or redistributed.",
      },
      citation: "",
      notes: "Generated from local structured feature capture.",
    });
  }
  return [...sourceMap.values()];
}

function buildV2Clip(clipSessionId, rows) {
  const first = rows[0] || {};
  const meta = first.meta || getCaptureMeta();
  const clipStartTimeMs = Number(first.sessionStartTimeMs || first.timeMs || 0);
  const clipBaseline = estimateClipBaseline(rows);
  const frames = rows.map((row, index) => toV2Frame(row, index, clipBaseline, clipStartTimeMs));
  const quality = calculateQuality(rows);
  const scoreStats = calculateScoreStats(rows);
  const visualStats = calculateFeatureStats(rows, "features");
  const audioStats = calculateFeatureStats(rows, "audio");
  const durationMs = calculateDurationMs(rows, clipStartTimeMs);
  const target = normalizeScoreObject(scoreStats.mean || zeroScores());
  const dominant = getDominantScoreKey(scoreStats.max || zeroScores());

  return {
    clipId: clipSessionId,
    sourceId: meta.sourceId,
    createdAt: first.sessionStartedAt || first.createdAt || new Date().toISOString(),
    sourceRef: {
      externalId: "",
      fileName: "",
      datasetSplit: "unknown",
      fold: null,
      sourceNote: meta.sourceNote || first.sourceNote || "",
    },
    scene: meta.scene,
    device: {
      ...meta.device,
      audioSampleRate: meta.device.audioSampleRate || audioContext?.sampleRate || null,
    },
    subject: meta.subject,
    quality,
    labels: {
      target,
      auxiliary: {
        neutral: Number(Math.max(0, 1 - Math.max(...Object.values(target))).toFixed(4)),
        unknown: quality.trainable ? 0 : 1,
      },
      valenceArousal: estimateValenceArousal(target),
      sourceLabel: dominant,
      sourceDistribution: target,
      human: {
        labelerId: "",
        target,
        auxiliary: {
          neutral: Number(Math.max(0, 1 - Math.max(...Object.values(target))).toFixed(4)),
        },
        confidence: quality.qualityLevel === "good" ? 0.45 : 0.25,
        description: {
          zh: "由规则原型自动生成的片段级弱标签，后续需要人工复核。",
          en: "Weak clip-level labels generated by the rule prototype. Human review is recommended.",
        },
        updatedAt: new Date().toISOString(),
      },
    },
    clipFeatures: {
      sampledFrames: rows.length,
      durationMs,
      visualStats,
      audioStats,
      scoreStats,
      sceneStats: {
        faceRate: quality.faceRate,
        audioRate: quality.audioRate,
        dominantEmotion: dominant,
      },
    },
    frames,
    events: detectSimpleEvents(frames),
    splits: {
      randomSplit: "unknown",
      crossSceneSplit: "unknown",
      crossSubjectSplit: "unknown",
      crossSourceSplit: "unknown",
    },
    notes: "V2 clip generated from structured rows. Raw video/audio/images are not stored.",
  };
}

function toV2Frame(row, index, clipBaseline, clipStartTimeMs) {
  const features = row.features ? { ...row.features, baselineDelta: calculateBaselineDelta(row.features, clipBaseline) } : {};
  return {
    frameIndex: index,
    timeMs: Math.max(0, Number(row.timeMs || 0) - clipStartTimeMs),
    faceDetected: Boolean(row.faceDetected),
    features,
    audio: normalizeAudioFeature(row.audio),
    auEvidence: estimateAuEvidence(row.features),
    scores: normalizeScoreObject(row.scores || zeroScores()),
    landmarks: row.landmarks || null,
  };
}

function calculateQuality(rows) {
  const total = rows.length;
  const faceCount = rows.filter((row) => row.faceDetected).length;
  const audioCount = rows.filter((row) => (row.audio?.level || 0) > 0.004).length;
  const faceRate = total ? faceCount / total : 0;
  const audioRate = total ? audioCount / total : 0;
  const hasAudio = audioCount > 0;
  const hasVisual = faceCount > 0;
  const qualityLevel = faceRate >= 0.72 && (audioRate >= 0.15 || !hasAudio) ? "good" : faceRate >= 0.35 ? "review" : "bad";
  return {
    trainable: qualityLevel !== "bad" && hasVisual,
    faceRate: Number(faceRate.toFixed(4)),
    audioRate: Number(audioRate.toFixed(4)),
    validFrameCount: faceCount,
    totalFrameCount: total,
    labelConfidence: null,
    agreement: null,
    genuineness: null,
    uncertain: qualityLevel !== "good",
    mixedEmotion: hasMixedEmotion(rows),
    nonFace: !hasVisual,
    hasAudio,
    hasVisual,
    qualityLevel,
  };
}

function calculateScoreStats(rows) {
  const keys = Object.keys(zeroScores());
  const values = keys.reduce((result, key) => ({ ...result, [key]: [] }), {});
  for (const row of rows) {
    for (const key of keys) {
      values[key].push(row.scores?.[key] ?? 0);
    }
  }
  return {
    mean: mapStats(values, average),
    max: mapStats(values, (items) => Math.max(0, ...items)),
    min: mapStats(values, (items) => (items.length ? Math.min(...items) : 0)),
  };
}

function calculateFeatureStats(rows, key) {
  const samples = rows.map((row) => row[key]).filter(Boolean);
  if (!samples.length) return {};
  const fields = new Set(samples.flatMap((sample) => Object.keys(sample).filter((field) => typeof sample[field] === "number")));
  const stats = {};
  for (const field of fields) {
    const values = samples.map((sample) => sample[field]).filter((value) => typeof value === "number");
    stats[field] = {
      mean: Number(average(values).toFixed(6)),
      max: Number(Math.max(...values).toFixed(6)),
      min: Number(Math.min(...values).toFixed(6)),
    };
  }
  return stats;
}

function detectSimpleEvents(frames) {
  const events = [];
  let active = null;
  frames.forEach((frame, index) => {
    const scores = frame.scores || zeroScores();
    const dominant = getDominantScoreKey(scores);
    const strength = scores[dominant] || 0;
    if (!active && strength >= 0.38) {
      active = {
        eventId: "",
        eventType: "macro",
        onsetFrame: index,
        apexFrame: index,
        offsetFrame: index,
        maxStrength: strength,
        targetKey: dominant,
      };
      return;
    }
    if (!active) return;
    if (strength > active.maxStrength) {
      active.maxStrength = strength;
      active.apexFrame = index;
      active.targetKey = dominant;
    }
    active.offsetFrame = index;
    if (strength < 0.2 || index === frames.length - 1) {
      events.push(finalizeSimpleEvent(active, frames, events.length));
      active = null;
    }
  });
  return events.filter((event) => event.durationMs >= 180);
}

function finalizeSimpleEvent(event, frames, index) {
  const onset = frames[event.onsetFrame] || frames[0];
  const apex = frames[event.apexFrame] || onset;
  const offset = frames[event.offsetFrame] || apex;
  const durationMs = Math.max(0, (offset.timeMs || 0) - (onset.timeMs || 0));
  const target = zeroScores();
  target[event.targetKey] = Number(event.maxStrength.toFixed(4));
  return {
    eventId: `event-${index + 1}`,
    eventType: durationMs > 0 && durationMs < 500 ? "micro" : "macro",
    onsetFrame: event.onsetFrame,
    apexFrame: event.apexFrame,
    offsetFrame: event.offsetFrame,
    durationMs,
    auEvidence: apex.auEvidence || {},
    target,
    auxiliary: {
      neutral: Number(Math.max(0, 1 - event.maxStrength).toFixed(4)),
    },
    eventFeatures: {
      onsetFeatures: onset.features || {},
      apexFeatures: apex.features || {},
      offsetFeatures: offset.features || {},
      deltaOnsetToApex: deltaObjects(apex.features || {}, onset.features || {}),
      deltaApexToOffset: deltaObjects(offset.features || {}, apex.features || {}),
      velocity: {},
      windowStats: {},
    },
    spotting: {
      confidence: Number(Math.min(0.8, event.maxStrength).toFixed(4)),
      method: "rule_v1",
    },
  };
}

async function addRow(row) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("rows", "readwrite");
    tx.objectStore("rows").put(row);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

async function getAllRows() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("rows", "readonly");
    const request = tx.objectStore("rows").getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function refreshDbCount() {
  if (!db) return;
  const count = await new Promise((resolve, reject) => {
    const tx = db.transaction("rows", "readonly");
    const request = tx.objectStore("rows").count();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  dbCountEl.textContent = count;
}

async function exportDatabase(type) {
  const rows = await getAllRows();
  if (!rows.length) {
    statusEl.textContent = "没有可导出的数据库数据。";
    return;
  }

  const timestamp = new Date().toISOString().replaceAll(":", "-");
  if (type === "v2json") {
    const database = buildV2Database(rows);
    download(
      `aigalss-database-v2-${timestamp}.json`,
      JSON.stringify(database, null, 2),
      "application/json",
    );
    statusEl.textContent = `已导出 V2 JSON：${database.clips.length} 个片段，${rows.length} 帧。`;
    return;
  }

  if (type === "json") {
    download(
      `expression-database-${timestamp}.json`,
      JSON.stringify(
        {
          version: 1,
          createdAt: new Date().toISOString(),
          note: "只包含分析特征，不包含原始视频或音频。",
          v2ExportAvailable: true,
          rows,
        },
        null,
        2,
      ),
      "application/json",
    );
    return;
  }

  download(`expression-database-${timestamp}.csv`, toCsv(rows), "text/csv;charset=utf-8");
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
        row.createdAt,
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

async function clearDatabase() {
  const confirmed = window.confirm("确定清空本地数据库吗？这个操作不能撤销。");
  if (!confirmed) return;
  await new Promise((resolve, reject) => {
    const tx = db.transaction("rows", "readwrite");
    tx.objectStore("rows").clear();
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  await refreshDbCount();
  statusEl.textContent = "本地数据库已清空。";
}

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("aigalss-expression-db", 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("rows")) {
        const store = database.createObjectStore("rows", { keyPath: "id" });
        store.createIndex("sessionId", "sessionId", { unique: false });
        store.createIndex("createdAt", "createdAt", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function updateSessionStats() {
  sessionFramesEl.textContent = sessionFrames;
  faceFramesEl.textContent = faceFrames;
}

function resizeCanvas() {
  const width = captureVideo.videoWidth || captureCanvas.clientWidth || 1280;
  const height = captureVideo.videoHeight || captureCanvas.clientHeight || 720;
  if (captureCanvas.width !== width || captureCanvas.height !== height) {
    captureCanvas.width = width;
    captureCanvas.height = height;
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
  throw new Error("模型资源加载失败，请换网络后重试。");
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
  return keys.reduce((result, key) => {
    result[key] = Number((samples.reduce((sum, item) => sum + item[key], 0) / samples.length).toFixed(6));
    return result;
  }, {});
}

function averageAudioFeatures(samples) {
  return {
    level: average(samples.map((sample) => sample.level)),
    pitch: average(samples.map((sample) => sample.pitch).filter(Boolean)),
    pitchChange: average(samples.map((sample) => sample.pitchChange)),
    stress: average(samples.map((sample) => sample.stress)),
  };
}

function makeSourceId(value) {
  const safe = String(value || "self_collected")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `source-${safe || "self-collected"}`;
}

function inferSourceType(genre) {
  return genre === "public_dataset" ? "public_dataset" : "self_collected";
}

function groupBy(items, getKey) {
  return items.reduce((groups, item) => {
    const key = getKey(item);
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
    return groups;
  }, {});
}

function mapStats(valuesByKey, reducer) {
  return Object.fromEntries(
    Object.entries(valuesByKey).map(([key, values]) => [key, Number(reducer(values).toFixed(4))]),
  );
}

function normalizeScoreObject(scores) {
  const result = {};
  for (const key of Object.keys(zeroScores())) {
    const value = scores?.[key] ?? 0;
    result[key] = Number(Math.max(0, Math.min(1, value > 1 ? value / 100 : value)).toFixed(4));
  }
  return result;
}

function normalizeAudioFeature(audio) {
  const source = audio || {};
  return {
    level: source.level || 0,
    pitch: source.pitch || 0,
    pitchChange: source.pitchChange || 0,
    stress: source.stress || 0,
    pitchMean: source.pitch || 0,
    pitchVariance: 0,
    energyMean: source.level || 0,
    energyVariance: 0,
    speakingRate: null,
    pauseRatio: null,
    spectralCentroid: null,
    jitter: null,
    shimmer: null,
    voicedRatio: source.pitch > 0 ? 1 : 0,
  };
}

function estimateAuEvidence(features) {
  if (!features) return {};
  return {
    AU1: scale01(features.browCenter, 0.02, 0.09),
    AU2: scale01(Math.max(features.browLeft || 0, features.browRight || 0), 0.08, 0.18),
    AU4: scale01(0.16 - Math.min(features.browLeft || 0, features.browRight || 0), 0.01, 0.07),
    AU5: scale01(features.eyeOpen, 0.055, 0.12),
    AU6: scale01(features.mouthCornerLift, 0.005, 0.04),
    AU9: scale01(features.noseWrinkle, 0.001, 0.012),
    AU10: scale01(features.upperLipRaise, 0.001, 0.02),
    AU12: scale01(features.mouthCornerLift, 0.004, 0.05),
    AU14: scale01(features.mouthAsymmetry, 0.004, 0.045),
    AU15: scale01(-(features.mouthCornerLift || 0), 0.002, 0.035),
    AU23: scale01(0.34 - (features.mouthWidth || 0), 0.01, 0.09),
    AU24: scale01(0.32 - (features.mouthWidth || 0), 0.01, 0.08),
    AU25: scale01(features.mouthOpen, 0.015, 0.06),
    AU26: scale01(features.jawDrop, 0.18, 0.32),
    AU27: scale01(features.mouthOpen, 0.06, 0.16),
  };
}

function scale01(value, low, high) {
  if (!Number.isFinite(value) || high <= low) return 0;
  return Number(Math.max(0, Math.min(1, (value - low) / (high - low))).toFixed(4));
}

function calculateBaselineDelta(features, base) {
  if (!features || !base) return {};
  const result = {};
  for (const [key, value] of Object.entries(features)) {
    if (key === "time" || typeof value !== "number" || typeof base[key] !== "number") continue;
    result[key] = Number((value - base[key]).toFixed(6));
  }
  return result;
}

function getDominantScoreKey(scores) {
  return Object.entries(scores || zeroScores()).sort((a, b) => b[1] - a[1])[0]?.[0] || "unknown";
}

function hasMixedEmotion(rows) {
  const strongKeys = new Set();
  for (const row of rows) {
    for (const [key, value] of Object.entries(row.scores || {})) {
      if (value >= 35) strongKeys.add(key);
    }
  }
  return strongKeys.size > 1;
}

function calculateDurationMs(rows, startTimeMs = null) {
  if (rows.length < 2) return null;
  const first = startTimeMs ?? rows[0].timeMs ?? 0;
  const last = rows[rows.length - 1].timeMs || first;
  return Math.max(0, Math.round(last - first));
}

function estimateClipBaseline(rows) {
  const featureRows = rows.filter((row) => row.features).slice(0, 20);
  return featureRows.length ? averageFeatures(featureRows.map((row) => row.features)) : null;
}

function estimateValenceArousal(target) {
  const valence = (target.happy || 0) * 0.8 - (target.anger || 0) * 0.55 - (target.sadness || 0) * 0.75 - (target.disgust || 0) * 0.45 - (target.contempt || 0) * 0.35;
  const arousal = (target.surprise || 0) * 0.85 + (target.anger || 0) * 0.75 + (target.happy || 0) * 0.35 - (target.sadness || 0) * 0.25;
  return {
    valence: Number(Math.max(-1, Math.min(1, valence)).toFixed(4)),
    arousal: Number(Math.max(-1, Math.min(1, arousal)).toFixed(4)),
  };
}

function deltaObjects(a, b) {
  const result = {};
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const key of keys) {
    if (typeof a[key] === "number" && typeof b[key] === "number") {
      result[key] = Number((a[key] - b[key]).toFixed(6));
    }
  }
  return result;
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

function getRms(buffer) {
  let sum = 0;
  for (let index = 0; index < buffer.length; index += 1) {
    sum += buffer[index] * buffer[index];
  }
  return Math.sqrt(sum / buffer.length);
}

function estimatePitch(buffer, sampleRateValue) {
  const rms = getRms(buffer);
  if (rms < 0.01) return 0;

  let bestOffset = -1;
  let bestCorrelation = 0;
  const minOffset = Math.floor(sampleRateValue / 420);
  const maxOffset = Math.floor(sampleRateValue / 75);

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
  return sampleRateValue / bestOffset;
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function clampScore(value) {
  return Math.max(0, Math.min(100, value));
}

function deadzone(value, threshold) {
  return Math.max(0, value - threshold);
}

function escapeCsv(value) {
  const text = String(value);
  if (!/[",\n]/.test(text)) return text;
  return `"${text.replaceAll('"', '""')}"`;
}
