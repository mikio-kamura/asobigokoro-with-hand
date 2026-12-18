import { BASE } from "./base.js";

const MP = `${BASE}vendor/mediapipe`;
const MODEL = `${MP}/hand_landmarker.task`;

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp01 = v => Math.max(0, Math.min(1, v));

export function readHand(L0, aspect = 1) {
  const L = L0.map(q => ({ x: q.x * aspect, y: q.y }));
  const palm = dist(L[0], L[9]) || 1e-6;
  const up = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([t, j]) => dist(L[0], L[t]) > dist(L[0], L[j]) * 1.12);
  const thumb = dist(L[4], L[5]) > palm * 0.55 && dist(L[4], L[17]) > dist(L[3], L[17]);
  const reach = [8, 12, 16, 20].reduce((s, t) => s + dist(L[0], L[t]), 0) / 4 / palm;
  const v1 = [L[8].x - L[5].x, L[8].y - L[5].y], v2 = [L[12].x - L[9].x, L[12].y - L[9].y];
  const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / ((Math.hypot(...v1) * Math.hypot(...v2)) || 1e-6);
  const spread = Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
  const ext = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([t, j]) => clamp01((dist(L[0], L[t]) / (dist(L[0], L[j]) || 1e-6) - 0.98) / 0.3));
  const thumbExt = dist(L[4], L[17]) > dist(L[3], L[17]) ? clamp01((dist(L[4], L[5]) / palm - 0.4) / 0.3) : 0;
  return {
    x: 1 - L0[8].x,
    close: clamp01((1.85 - reach) / 0.8),
    scissor: clamp01((dist(L[8], L[12]) / palm - 0.25) / 0.55),
    spread,
    fingers: up.filter(Boolean).length + (thumb ? 1 : 0),
    open: ext.reduce((s, v) => s + v, 0) + thumbExt,
    pinch: dist(L[4], L[8]) / palm < 0.3,
  };
}

const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
               [9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];

export async function startHand(onHand, onStatus) {
  const box = document.createElement("div");
  box.className = "cam";
  box.innerHTML = `<video playsinline muted></video><canvas></canvas><p class="cam-status">カメラを起動中…</p>`;
  document.body.append(box);
  const video = box.querySelector("video"), canvas = box.querySelector("canvas"), status = box.querySelector(".cam-status");
  const say = t => { status.textContent = t; status.hidden = !t; onStatus?.(t); };

  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false });
    await video.play();
  } catch (e) {
    say("カメラが使えません");
    throw e;
  }
  say("手の読みとりを準備中…");
  const { FilesetResolver, HandLandmarker } = await import(`${MP}/vision_bundle.mjs`);
  const files = await FilesetResolver.forVisionTasks(`${MP}/wasm`);
  const marker = await HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: MODEL, delegate: "GPU" },
    runningMode: "VIDEO", numHands: 1,
  });
  say("手をカメラに見せてください");

  const ctx = canvas.getContext("2d");
  let last = -1, running = true;
  function loop() {
    if (!running) return;
    requestAnimationFrame(loop);
    if (video.currentTime === last) return;
    last = video.currentTime;
    const res = marker.detectForVideo(video, performance.now());
    const L = res.landmarks?.[0];
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!L) { say("手をカメラに見せてください"); onHand(null); return; }
    say("");
    const P = i => [L[i].x * canvas.width, L[i].y * canvas.height];
    ctx.lineWidth = 4; ctx.strokeStyle = "#161616";
    for (const [a, b] of BONES) { ctx.beginPath(); ctx.moveTo(...P(a)); ctx.lineTo(...P(b)); ctx.stroke(); }
    for (let i = 0; i < 21; i++) {
      ctx.beginPath(); ctx.arc(...P(i), i === 8 ? 10 : 6, 0, Math.PI * 2);
      ctx.fillStyle = i === 8 ? "#2457d6" : "#f6c500"; ctx.fill(); ctx.stroke();
    }
    onHand(readHand(L, canvas.width / canvas.height || 1));
  }
  loop();

  return function stop() {
    running = false;
    video.srcObject?.getTracks().forEach(t => t.stop());
    marker.close?.();
    box.remove();
  };
}
