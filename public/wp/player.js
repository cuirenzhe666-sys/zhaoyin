// ————————————————————————————————————————————————
// 勘界吏（高模角色）与第三人称镜头、行走、碰撞
// 所有部件由本地几何与程序化贴图拼装，无外部模型
// ————————————————————————————————————————————————
import * as THREE from "three";
import { walkable, groundY, footOf } from "./world.js";
import { WORLD_META } from "./data.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

function tubeBetween(a, b, r, mat, seg = 8) {
  const d = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, d, seg, 1), mat);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  m.castShadow = true;
  return m;
}

export function createPlayer(scene, world, opts = {}) {
  const M = world.M;
  const dom = opts.dom || null;

  // —— 材质 ——
  const clothTex = M.cloth.map;
  const robeMat = new THREE.MeshStandardMaterial({ color: 0x35525c, map: clothTex, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide });
  const robeDark = new THREE.MeshStandardMaterial({ color: 0x223740, map: clothTex, roughness: 0.92, side: THREE.DoubleSide });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xc39a52, roughness: 0.55, metalness: 0.25 });
  const trimDark = new THREE.MeshStandardMaterial({ color: 0x6b4a24, roughness: 0.7, metalness: 0.1 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd6ac86, roughness: 0.78, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.72 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x241a14, roughness: 0.76 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x161b28, roughness: 0.62, metalness: 0.08 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x5a3d26, roughness: 0.82 });
  const brassMat = M.gold;
  const jadeMat = new THREE.MeshStandardMaterial({ color: 0x7fd6c2, roughness: 0.25, metalness: 0.1, emissive: 0x1b5a4e, emissiveIntensity: 0.5 });
  const paperMat = M.paper;

  const root = new THREE.Group(); root.name = "surveyor";
  const body = new THREE.Group(); root.add(body); // 行走起伏用

  function part(geo, mat, parent = body) {
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }

  // —— 袍裙（Lathe 旋转体，下摆外展、束腰）——
  {
    const pts = [
      new THREE.Vector2(0.02, 0.035), new THREE.Vector2(0.48, 0.035), new THREE.Vector2(0.5, 0.09),
      new THREE.Vector2(0.455, 0.34), new THREE.Vector2(0.405, 0.68), new THREE.Vector2(0.35, 0.98),
      new THREE.Vector2(0.325, 1.14), new THREE.Vector2(0.30, 1.18)
    ];
    const skirt = part(new THREE.LatheGeometry(pts, 30), robeMat, root);
    // 下摆镶边
    const hem = part(new THREE.TorusGeometry(0.492, 0.028, 8, 36), trimMat, root); hem.rotation.x = Math.PI / 2; hem.position.y = 0.1;
    // 裙前中缝与蔽膝（礼制纹饰）
    const front = part(new THREE.BoxGeometry(0.2, 0.82, 0.03), robeDark, root); front.position.set(0, 0.62, 0.425); front.rotation.x = -0.075;
    const frontTrim = part(new THREE.BoxGeometry(0.24, 0.07, 0.036), trimMat, root); frontTrim.position.set(0, 0.24, 0.475); frontTrim.rotation.x = 0.02;
    const frontTrim2 = part(new THREE.BoxGeometry(0.24, 0.045, 0.036), trimMat, root); frontTrim2.position.set(0, 0.96, 0.37); frontTrim2.rotation.x = -0.12;
    // 蔽膝上的玉纹小方块
    for (let i = 0; i < 3; i++) {
      const d = part(new THREE.BoxGeometry(0.09, 0.09, 0.02), trimMat, root);
      d.position.set(0, 0.44 + i * 0.18, 0.445 - i * 0.018); d.rotation.z = Math.PI / 4; d.rotation.x = -0.075;
    }
    // 侧开衩饰条
    for (const sx of [-1, 1]) {
      const st = part(new THREE.BoxGeometry(0.035, 0.72, 0.03), robeDark, root);
      st.position.set(sx * 0.36, 0.5, 0.29); st.rotation.x = -0.12; st.rotation.y = sx * 0.45;
    }
  }
  // —— 躯干（Lathe：束腰、宽胸、叠肩）——
  {
    const pts = [
      new THREE.Vector2(0.305, 1.1), new THREE.Vector2(0.335, 1.28), new THREE.Vector2(0.365, 1.52),
      new THREE.Vector2(0.365, 1.68), new THREE.Vector2(0.30, 1.82), new THREE.Vector2(0.205, 1.9)
    ];
    part(new THREE.LatheGeometry(pts, 28), robeMat);
    // 交领（右衽：左襟压右襟，呈 y 形）
    for (const sx of [-1, 1]) {
      const lapel = part(new THREE.BoxGeometry(0.075, 0.62, 0.04), trimDark);
      lapel.position.set(sx * 0.085, 1.63, 0.305); lapel.rotation.z = sx * 0.52; lapel.rotation.x = -0.1;
    }
    // 内衬白领
    for (const sx of [-1, 1]) {
      const coll = part(new THREE.BoxGeometry(0.05, 0.34, 0.045), M.paper);
      coll.position.set(sx * 0.06, 1.83, 0.235); coll.rotation.z = sx * 0.55; coll.rotation.x = -0.35;
    }
    // 胸前补子（勘界吏云鹤纹）
    const badge = part(new THREE.BoxGeometry(0.27, 0.27, 0.035), robeDark); badge.position.set(0, 1.5, 0.365); badge.rotation.x = -0.04;
    const badgeRim = part(new THREE.BoxGeometry(0.31, 0.31, 0.028), trimMat); badgeRim.position.set(0, 1.5, 0.36); badgeRim.rotation.x = -0.04;
    const badgeCore = part(new THREE.BoxGeometry(0.23, 0.23, 0.04), robeDark); badgeCore.position.set(0, 1.5, 0.368); badgeCore.rotation.x = -0.04;
    // 肩部云肩（双层）
    const sh = part(new THREE.CylinderGeometry(0.2, 0.46, 0.2, 28, 1, false, 0, Math.PI * 2), robeDark); sh.position.y = 1.8; sh.scale.set(1.05, 1, 0.8);
    const shRim = part(new THREE.TorusGeometry(0.455, 0.028, 8, 32), trimMat); shRim.rotation.x = Math.PI / 2; shRim.position.y = 1.7; shRim.scale.set(1.05, 0.8, 1);
    // 腰带 + 带扣 + 佩玉
    const belt = part(new THREE.CylinderGeometry(0.347, 0.36, 0.15, 28, 1, true), leatherMat); belt.position.y = 1.15;
    const beltLow = part(new THREE.TorusGeometry(0.355, 0.022, 8, 32), trimMat); beltLow.rotation.x = Math.PI / 2; beltLow.position.y = 1.075;
    const beltTop = beltLow.clone(); beltTop.position.y = 1.225; body.add(beltTop);
    const buckle = part(new THREE.BoxGeometry(0.17, 0.15, 0.055), brassMat); buckle.position.set(0, 1.15, 0.35);
    const buckleCore = part(new THREE.BoxGeometry(0.09, 0.08, 0.065), jadeMat); buckleCore.position.set(0, 1.15, 0.355);
    // 腰间革囊（右前）
    const pouch = part(new THREE.BoxGeometry(0.2, 0.24, 0.12), leatherMat); pouch.position.set(0.25, 1.0, 0.24); pouch.rotation.y = 0.55; pouch.rotation.x = 0.1;
    const pouchFlap = part(new THREE.BoxGeometry(0.215, 0.1, 0.13), trimDark); pouchFlap.position.set(0.262, 1.08, 0.25); pouchFlap.rotation.y = 0.55;
    // 佩玉（左腰）
    const cord1 = tubeBetween(new THREE.Vector3(-0.26, 1.09, 0.26), new THREE.Vector3(-0.3, 0.9, 0.31), 0.014, trimDark, 6); body.add(cord1);
    const jadeP = part(new THREE.TorusGeometry(0.07, 0.028, 10, 22), jadeMat); jadeP.position.set(-0.3, 0.81, 0.32); jadeP.rotation.x = 0.15; jadeP.rotation.y = 0.5;
    const tassel = part(new THREE.ConeGeometry(0.035, 0.2, 8), trimMat); tassel.position.set(-0.3, 0.66, 0.33); tassel.rotation.x = Math.PI;
    // 卷宗筒（背后交叉背带）
    const tube = part(new THREE.CylinderGeometry(0.085, 0.085, 0.78, 14), leatherMat); tube.position.set(-0.12, 1.52, -0.34); tube.rotation.z = 0.62; tube.rotation.x = 0.1;
    for (const s of [-1, 1]) {
      const cap = part(new THREE.CylinderGeometry(0.095, 0.095, 0.06, 14), brassMat);
      cap.position.set(-0.12 + s * 0.208, 1.52 + s * 0.292, -0.34 + s * 0.04); cap.rotation.z = 0.62; cap.rotation.x = 0.1;
    }
    // 前胸斜挎带（右肩至左腰）
    body.add(tubeBetween(new THREE.Vector3(0.27, 1.84, 0.16), new THREE.Vector3(-0.25, 1.1, 0.305), 0.035, leatherMat, 8));
    body.add(tubeBetween(new THREE.Vector3(0.27, 1.84, -0.16), new THREE.Vector3(-0.25, 1.1, -0.3), 0.035, leatherMat, 8));
    body.add(tubeBetween(new THREE.Vector3(0.27, 1.84, 0.155), new THREE.Vector3(0.27, 1.84, -0.155), 0.04, leatherMat, 8));
    // 背带铜扣
    const clip = part(new THREE.BoxGeometry(0.09, 0.09, 0.06), brassMat); clip.position.set(0.02, 1.5, 0.295); clip.rotation.x = -0.12;
  }
  // —— 臂与手（肩关节枢轴）——
  function makeArm(side) { // side: -1 左 / +1 右
    const arm = new THREE.Group();
    arm.position.set(side * 0.42, 1.77, 0);
    // 肩甲球
    const cap = part(new THREE.SphereGeometry(0.155, 18, 14), robeDark, arm); cap.position.set(0, 0.0, 0); cap.scale.set(1.05, 0.82, 1.0);
    // 上臂袖
    const upGeo = new THREE.CylinderGeometry(0.115, 0.135, 0.46, 14, 1); upGeo.translate(0, -0.23, 0);
    part(upGeo, robeMat, arm);
    // 前臂宽袖（喇叭口）
    const loGeo = new THREE.CylinderGeometry(0.15, 0.2, 0.44, 16, 1, true); loGeo.translate(0, -0.68, 0);
    const sleeve = part(loGeo, robeMat, arm); sleeve.rotation.x = 0; sleeve.material.side = THREE.DoubleSide;
    const cuff = part(new THREE.TorusGeometry(0.2, 0.022, 8, 24), trimMat, arm); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.9;
    const cuff2 = part(new THREE.TorusGeometry(0.155, 0.018, 8, 24), trimDark, arm); cuff2.rotation.x = Math.PI / 2; cuff2.position.y = -0.47;
    // 手
    const hand = part(new THREE.SphereGeometry(0.075, 14, 12), skinMat, arm); hand.position.set(0, -0.95, 0.0); hand.scale.set(0.9, 1.15, 1.0);
    // 护腕
    const wrist = part(new THREE.CylinderGeometry(0.078, 0.085, 0.12, 12), trimDark, arm); wrist.position.set(0, -0.9, 0);
    if (side > 0) {
      // 界尺（铜首木身，刻分度）
      const ruler = new THREE.Group();
      const rr = part(new THREE.BoxGeometry(0.062, 1.18, 0.038), M.woodDark, ruler); rr.position.y = 0.34;
      const cap1 = part(new THREE.BoxGeometry(0.075, 0.12, 0.05), brassMat, ruler); cap1.position.y = 0.96;
      const cap2 = part(new THREE.BoxGeometry(0.075, 0.1, 0.05), brassMat, ruler); cap2.position.y = -0.26;
      for (let i = 0; i < 9; i++) {
        const tick = part(new THREE.BoxGeometry(0.034, 0.016, 0.045), brassMat, ruler); tick.position.set(0, -0.1 + i * 0.115, 0.002);
      }
      ruler.position.set(0, -0.95, 0.06); ruler.rotation.x = -0.15;
      arm.add(ruler);
      arm.userData.ruler = ruler;
    }
    arm.rotation.z = side * 0.14;
    body.add(arm);
    return arm;
  }
  const armL = makeArm(-1), armR = makeArm(1);

  // —— 颈与头 ——
  const head = new THREE.Group(); head.position.set(0, 2.105, 0); body.add(head);
  {
    const neck = part(new THREE.CylinderGeometry(0.095, 0.115, 0.18, 16), skinMat); neck.position.set(0, -0.17, 0);
    const collar = part(new THREE.TorusGeometry(0.115, 0.03, 8, 20), trimMat); collar.rotation.x = Math.PI / 2; collar.position.set(0, -0.1, 0);
    const skull = part(new THREE.SphereGeometry(0.205, 28, 22), skinMat); skull.scale.set(0.95, 1.06, 0.98);
    // 下颌略收
    const jaw = part(new THREE.SphereGeometry(0.15, 20, 14), skinMat); jaw.position.set(0, -0.1, 0.055); jaw.scale.set(0.92, 0.8, 0.9);
    // 耳
    for (const sx of [-1, 1]) {
      const ear = part(new THREE.SphereGeometry(0.05, 12, 10), skinMat); ear.position.set(sx * 0.195, -0.01, 0.0); ear.scale.set(0.55, 1.05, 0.8);
    }
    // 鼻
    const nose = part(new THREE.ConeGeometry(0.036, 0.11, 10), skinMat); nose.position.set(0, -0.015, 0.205); nose.rotation.x = Math.PI / 2;
    // 眼与眉
    for (const sx of [-1, 1]) {
      const eyeW = part(new THREE.SphereGeometry(0.033, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.5 })); eyeW.position.set(sx * 0.08, 0.025, 0.176); eyeW.scale.set(1.25, 0.72, 0.6);
      const eye = part(new THREE.SphereGeometry(0.02, 10, 8), hairMat); eye.position.set(sx * 0.08, 0.025, 0.196);
      const brow = part(new THREE.BoxGeometry(0.085, 0.02, 0.025), hairMat); brow.position.set(sx * 0.082, 0.085, 0.19); brow.rotation.z = -sx * 0.16;
    }
    // 髭须与颔下短须
    const mst = part(new THREE.BoxGeometry(0.11, 0.022, 0.03), hairMat); mst.position.set(0, -0.075, 0.192);
    const goatee = part(new THREE.ConeGeometry(0.05, 0.16, 10), hairMat); goatee.position.set(0, -0.2, 0.12); goatee.rotation.x = -0.25;
    // 耳后鬓发
    for (const sx of [-1, 1]) {
      const sideburn = part(new THREE.BoxGeometry(0.035, 0.16, 0.1), hairMat); sideburn.position.set(sx * 0.19, 0.0, 0.02);
    }
    // —— 幞头（乌纱展翅）——
    const hatBase = part(new THREE.CylinderGeometry(0.212, 0.225, 0.15, 28, 1), hatMat); hatBase.position.y = 0.19;
    const hatBand = part(new THREE.TorusGeometry(0.218, 0.022, 8, 28), trimMat); hatBand.rotation.x = Math.PI / 2; hatBand.position.y = 0.125;
    const hatCrown = part(new THREE.SphereGeometry(0.215, 26, 18), hatMat); hatCrown.position.y = 0.265; hatCrown.scale.set(1.0, 0.72, 1.0);
    const hatTop = part(new THREE.SphereGeometry(0.085, 16, 12), hatMat); hatTop.position.y = 0.4; hatTop.scale.set(1, 0.8, 1);
    const hatJade = part(new THREE.BoxGeometry(0.085, 0.075, 0.035), jadeMat); hatJade.position.set(0, 0.19, 0.222);
    const hatJadeRim = part(new THREE.BoxGeometry(0.105, 0.095, 0.025), brassMat); hatJadeRim.position.set(0, 0.19, 0.213);
    // 展翅（左右帽翅，略向后上）
    for (const sx of [-1, 1]) {
      const wing = part(new THREE.BoxGeometry(0.36, 0.035, 0.115), hatMat); wing.position.set(sx * 0.375, 0.2, -0.075); wing.rotation.y = -sx * 0.16; wing.rotation.z = sx * 0.07;
      const wingTip = part(new THREE.BoxGeometry(0.12, 0.04, 0.135), hatMat); wingTip.position.set(sx * 0.56, 0.21, -0.105); wingTip.rotation.y = -sx * 0.16;
      const wingRoot = part(new THREE.CylinderGeometry(0.025, 0.035, 0.11, 8), brassMat); wingRoot.rotation.z = Math.PI / 2; wingRoot.position.set(sx * 0.21, 0.195, -0.03);
    }
    // 脑后垂带
    for (const sx of [-1, 1]) {
      const rib = part(new THREE.BoxGeometry(0.05, 0.32, 0.02), robeDark); rib.position.set(sx * 0.07, -0.02, -0.2); rib.rotation.x = 0.18;
    }
  }

  // —— 靴（行走时交替抬落；袍下只露靴尖）——
  const bootL = new THREE.Group(), bootR = new THREE.Group();
  for (const [bt, sx] of [[bootL, -1], [bootR, 1]]) {
    bt.position.set(sx * 0.15, 0, 0);
    const shoe = part(new THREE.SphereGeometry(0.115, 16, 12), bootMat, bt); shoe.position.set(0, 0.075, 0.12); shoe.scale.set(0.95, 0.7, 1.75);
    const sole = part(new THREE.BoxGeometry(0.22, 0.055, 0.42), new THREE.MeshStandardMaterial({ color: 0x120e0b, roughness: 0.95 }), bt); sole.position.set(0, 0.03, 0.13);
    const ankle = part(new THREE.CylinderGeometry(0.1, 0.11, 0.14, 14), bootMat, bt); ankle.position.set(0, 0.13, 0.0);
    root.add(bt);
  }

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(root);

  // —— 状态 ——
  const P = {
    pos: new THREE.Vector3(WORLD_META.spawn[0], 0, WORLD_META.spawn[1]),
    vel: new THREE.Vector3(), vy: 0, grounded: true,
    yaw: 0, // 角色朝向（模型正面 +Z）
    orbit: { yaw: WORLD_META.spawnLook, pitch: 0.34, dist: 9.2, targetDist: 9.2 },
    enabled: false, speed: 0, walkPhase: 0, stepAcc: 0, camInit: false, moving: false, running: false
  };
  P.pos.y = groundY(P.pos.x, P.pos.z);
  P.yaw = WORLD_META.spawnLook + Math.PI; // 初始背对镜头、面向古城河床方向
  const keys = Object.create(null);
  const camPos = new THREE.Vector3(), camTarget = new THREE.Vector3();
  let camLook = new THREE.Vector3();
  let jumpQueued = false;

  // —— 键盘 ——
  const KEYMAP = { KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", ArrowLeft: "l", KeyD: "r", ArrowRight: "r" };
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") { if (P.enabled) { jumpQueued = true; e.preventDefault(); } return; }
    const k = KEYMAP[e.code];
    if (k) { keys[k] = true; if (P.enabled) e.preventDefault(); }
    if (e.code === "ShiftLeft" || e.code === "ShiftRight") keys.run = true;
  });
  window.addEventListener("keyup", (e) => {
    const k = KEYMAP[e.code];
    if (k) keys[k] = false;
    if (e.code === "ShiftLeft" || e.code === "ShiftRight") keys.run = false;
  });
  window.addEventListener("blur", () => { for (const k in keys) keys[k] = false; });
  document.addEventListener("visibilitychange", () => { if (document.hidden) for (const k in keys) keys[k] = false; });

  // —— 鼠标 / 触摸拖动转向、滚轮缩放 ——
  const orbit = P.orbit;
  const drag = { active: false, id: -1, x: 0, y: 0 };
  if (dom) {
    dom.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      drag.active = true; drag.id = e.pointerId; drag.x = e.clientX; drag.y = e.clientY;
      try { dom.setPointerCapture(e.pointerId); } catch (_) {}
    });
    dom.addEventListener("pointermove", (e) => {
      if (!drag.active || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      if (!P.camInit) return;
      orbit.yaw -= dx * 0.0052;
      orbit.pitch = clamp(orbit.pitch + dy * 0.0042, -0.08, 1.05);
    });
    const endDrag = (e) => { if (e.pointerId === drag.id) { drag.active = false; drag.id = -1; } };
    dom.addEventListener("pointerup", endDrag);
    dom.addEventListener("pointercancel", endDrag);
    dom.addEventListener("wheel", (e) => { e.preventDefault(); orbit.targetDist = clamp(orbit.targetDist * (1 + Math.sign(e.deltaY) * 0.1), 4.6, 18); }, { passive: false });
    dom.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  // —— 碰撞推挤（圆形 + 带朝向矩形碰撞体，多轮迭代）——
  const PR = 0.42;
  // 矩形碰撞体（民居、宗祠、磨坊）：把点推出带朝向盒（半宽 bw / 半深 bd，朝向 rot）至 R 距离
  function pushOutBox(px, pz, c, R) {
    const cs = Math.cos(c.rot), sn = Math.sin(c.rot);
    const dx = px - c.x, dz = pz - c.z;
    const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs; // 世界 → 局部
    const qx = Math.max(-c.bw, Math.min(c.bw, lx)), qz = Math.max(-c.bd, Math.min(c.bd, lz));
    const ex = lx - qx, ez = lz - qz;
    const d2 = ex * ex + ez * ez;
    if (d2 >= R * R) return null;
    let ox, oz;
    if (d2 > 1e-10) {
      const d = Math.sqrt(d2), push = R - d;
      ox = (ex / d) * push; oz = (ez / d) * push;
    } else {
      // 点在盒内：向最近一面推出并补足半径
      const fx = c.bw - Math.abs(lx), fz = c.bd - Math.abs(lz);
      if (fx < fz) { ox = (lx >= 0 ? 1 : -1) * (fx + R); oz = 0; }
      else { ox = 0; oz = (lz >= 0 ? 1 : -1) * (fz + R); }
    }
    return [ox * cs + oz * sn, -ox * sn + oz * cs]; // 局部 → 世界
  }
  function resolveColliders(x, z) {
    let px = x, pz = z;
    for (let iter = 0; iter < 3; iter++) {
      for (const c of world.colliders) {
        if (c.bw !== undefined) {
          const out = pushOutBox(px, pz, c, PR);
          if (out) { px += out[0]; pz += out[1]; }
          continue;
        }
        const dx = px - c.x, dz = pz - c.z;
        const rr = c.r + PR;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2) || 0.0001;
        // 只处理薄层：若已深入过多（如传送/初始重叠）则强推至边界
        const push = rr - d;
        px += (dx / d) * push; pz += (dz / d) * push;
      }
    }
    return [px, pz];
  }

  function footSound() {
    const f = footOf(P.pos.x, P.pos.z);
    return f === "stone" ? 1 : f === "wood" ? 2 : f === "sand" ? 3 : 0;
  }

  function updateCamera(dt, snap = false) {
    const tgt = new THREE.Vector3(P.pos.x, P.pos.y + 1.52, P.pos.z);
    orbit.dist = lerp(orbit.dist, orbit.targetDist, 1 - Math.exp(-dt * 8));
    const cp = Math.cos(orbit.pitch), sp = Math.sin(orbit.pitch);
    const dir = new THREE.Vector3(Math.sin(orbit.yaw) * cp, sp, Math.cos(orbit.yaw) * cp);
    // 镜头遮挡：自目标点沿机位方向对碰撞圆求进入点，遇到墙体/房屋即拉近（留 0.34 m 余量）
    let dist = orbit.dist;
    const hLen = Math.hypot(dir.x, dir.z) || 1;
    const ux = dir.x / hLen, uz = dir.z / hLen;
    // 带朝向盒的 slab 相交：返回 [进入, 离开] 的水平距离；无交返回 null
    const boxSlab = (c, hw, hd, ox, oz) => {
      const cs = Math.cos(c.rot), sn = Math.sin(c.rot);
      const lox = ox * cs - oz * sn, loz = ox * sn + oz * cs;
      const ldx = ux * cs - uz * sn, ldz = ux * sn + uz * cs;
      let t0 = -1e9, t1 = 1e9;
      if (Math.abs(ldx) < 1e-6) { if (Math.abs(lox) > hw) return null; }
      else {
        let ta = (-hw - lox) / ldx, tb = (hw - lox) / ldx;
        if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
        if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
      }
      if (Math.abs(ldz) < 1e-6) { if (Math.abs(loz) > hd) return null; }
      else {
        let ta = (-hd - loz) / ldz, tb = (hd - loz) / ldz;
        if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
        if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
      }
      if (t0 > t1 || t1 <= 0) return null;
      return [t0, t1];
    };
    for (const c of world.colliders) {
      if (c.noCam) continue; // 低矮物（桥栏、绞盘）不遮挡镜头
      const ox = tgt.x - c.x, oz = tgt.z - c.z;
      if (c.bw !== undefined) {
        // 矩形屋身：向檐口外扩 0.75 m；若目标已贴近屋身（在外扩带内），只在镜头指向墙体时拉近
        const e = boxSlab(c, c.bw + 0.75, c.bd + 0.75, ox, oz);
        if (!e) continue;
        let t = e[0];
        if (t <= 0) {
          const e2 = boxSlab(c, c.bw + 0.06, c.bd + 0.06, ox, oz);
          if (!e2 || e2[0] <= 0) continue;
          t = e2[0];
        }
        const d3 = Math.max(1.2, t / hLen - 0.12);
        if (d3 < dist) dist = d3;
        continue;
      }
      if (c.r < 0.6) continue;
      const d0 = Math.hypot(ox, oz);
      if (d0 < c.r) continue; // 目标已在圆内（贴墙或传送），忽略此圆
      const proj = -(ox * ux + oz * uz); // 目标指向圆心在镜头方向上的投影
      if (proj <= 0) continue;
      const rr = c.r * 1.45 + 0.3; // 含屋檐出挑余量（碰撞圆小于屋顶外沿）
      if (proj >= d0 + rr) continue;
      const perp2 = d0 * d0 - proj * proj;
      if (perp2 >= rr * rr) continue;
      const t = proj - Math.sqrt(rr * rr - perp2); // 水平进入距离
      if (t < 0) continue;
      const d3 = t / hLen;
      if (d3 < dist) dist = d3;
    }
    if (dist < orbit.dist) dist = Math.max(1.2, dist - 0.12);
    const desired = tgt.clone().addScaledVector(dir, dist);
    // 防止镜头入地
    const ground = Math.max(groundY(desired.x, desired.z), -0.2);
    if (desired.y < ground + 0.85) desired.y = ground + 0.85;
    if (snap || !P.camInit) { camPos.copy(desired); camLook.copy(tgt); P.camInit = true; }
    else {
      const k = 1 - Math.exp(-dt * 11);
      camPos.lerp(desired, k);
      camLook.lerp(tgt, 1 - Math.exp(-dt * 16));
    }
    return { camPos, camLook };
  }

  let onCamUpdate = null; // 由 update 返回镜头位置，主循环设置相机
  function update(dt, t) {
    dt = Math.min(dt, 0.05);
    // 速度输入
    let ix = 0, iz = 0;
    if (P.enabled) {
      const fwd = (keys.f ? 1 : 0) - (keys.b ? 1 : 0);
      const str = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
      if (fwd !== 0 || str !== 0) {
        const fx = -Math.sin(orbit.yaw), fz = -Math.cos(orbit.yaw);
        const rx = Math.cos(orbit.yaw), rz = -Math.sin(orbit.yaw);
        ix = fx * fwd + rx * str; iz = fz * fwd + rz * str;
        const l = Math.hypot(ix, iz) || 1; ix /= l; iz /= l;
      }
    }
    const running = !!keys.run && (ix !== 0 || iz !== 0);
    const maxSpeed = running ? 8.4 : 5.0;
    // 加速/减速
    const acc = P.grounded ? 14 : 5.5;
    P.vel.x = lerp(P.vel.x, ix * maxSpeed, 1 - Math.exp(-dt * acc));
    P.vel.z = lerp(P.vel.z, iz * maxSpeed, 1 - Math.exp(-dt * acc));
    const wantedSpeed = Math.hypot(P.vel.x, P.vel.z);
    if (Math.abs(P.vel.x) < 0.02 && ix === 0) P.vel.x = 0;
    if (Math.abs(P.vel.z) < 0.02 && iz === 0) P.vel.z = 0;

    // 位移与碰撞
    let nx = P.pos.x + P.vel.x * dt, nz = P.pos.z + P.vel.z * dt;
    // 先按障碍圆推出，再判可行走；若推出后不可行走则退回
    let [cx0, cz0] = resolveColliders(nx, nz);
    const tryMove = (tx, tz) => {
      if (walkable(tx, tz)) { P.pos.x = tx; P.pos.z = tz; return true; }
      return false;
    };
    if (P.enabled) {
      if (!tryMove(cx0, cz0)) {
        // 轴向滑动
        let [ax, az] = resolveColliders(P.pos.x + P.vel.x * dt, P.pos.z);
        const movedX = tryMove(ax, P.pos.z);
        let [bx, bz] = resolveColliders(P.pos.x, P.pos.z + P.vel.z * dt);
        const movedZ = tryMove(P.pos.x, bz);
        if (!movedX) P.vel.x *= 0.4;
        if (!movedZ) P.vel.z *= 0.4;
        // 被卡住时尝试仅沿可行方向
        if (!movedX && !movedZ) {
          const [rx2, rz2] = resolveColliders(P.pos.x, P.pos.z);
          if (walkable(rx2, rz2)) { P.pos.x = rx2; P.pos.z = rz2; }
        }
      }
    }
    // 实际速度（供动画与脚步）
    P.speed = Math.hypot(P.vel.x, P.vel.z);
    P.moving = P.speed > 0.35;
    P.running = running;
    if (P.moving) {
      const wantYaw = Math.atan2(P.vel.x, P.vel.z);
      let dy = wantYaw - P.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      P.yaw += dy * (1 - Math.exp(-dt * 12));
    }

    // 跳跃与地面
    const gy = groundY(P.pos.x, P.pos.z);
    if (P.enabled && jumpQueued && P.grounded) {
      P.vy = 6.6; P.grounded = false;
      if (opts.audio) opts.audio.jump();
    }
    jumpQueued = false;
    if (!P.grounded) {
      P.vy -= 18.5 * dt;
      P.pos.y += P.vy * dt;
      if (P.pos.y <= gy && P.vy <= 0) {
        P.pos.y = gy; P.vy = 0; P.grounded = true;
        if (opts.audio) opts.audio.land();
        // 落地小尘/压身（视觉）由 stomp 完成
        P.stomp = 1;
      }
    } else {
      // 平滑贴地（上下坡、上下桥）
      const diff = gy - P.pos.y;
      if (diff > 0.9) { P.pos.y = gy; } // 上桥台阶
      else P.pos.y = lerp(P.pos.y, gy, 1 - Math.exp(-dt * 18));
      if (P.pos.y < gy - 0.02) P.pos.y = gy;
    }

    // 脚步
    if (P.grounded && P.speed > 0.6) {
      P.stepAcc += P.speed * dt;
      P.walkPhase += P.speed * dt * (running ? 1.12 : 1.5);
      const stride = running ? 2.35 : 1.85;
      if (P.stepAcc >= stride) {
        P.stepAcc -= stride;
        if (opts.audio) opts.audio.step(footSound());
      }
    } else {
      P.stepAcc = Math.min(P.stepAcc, 1.2);
    }

    // —— 角色动画 ——
    const moveAmt = clamp(P.speed / 5.0, 0, 1.55);
    const sw = Math.sin(P.walkPhase), cw = Math.cos(P.walkPhase);
    if (P.stomp) P.stomp = Math.max(0, P.stomp - dt * 5.2);
    const stomp = P.stomp ? Math.sin(P.stomp * Math.PI * 2) * P.stomp * 0.08 : 0;
    const air = P.grounded ? 0 : 1;
    // 身体起伏与压身
    body.position.y = P.grounded ? Math.abs(Math.cos(P.walkPhase)) * 0.055 * moveAmt - stomp : 0.04;
    body.rotation.x = P.grounded ? clamp(P.speed / 8.4, 0, 1) * 0.085 + (running ? 0.03 : 0) : clamp(P.vy * -0.025, -0.14, 0.2);
    body.rotation.z = sw * 0.023 * moveAmt;
    // 裙摆随步摆动（root 内 skirt 未单独分组，仅轻摆 root 不能被碰撞影响；用 body 摆动表达）
    // 手臂：左臂前后摆，右臂持尺摆幅小
    const armSwing = sw * 0.62 * moveAmt;
    armL.rotation.x = P.grounded ? armSwing - 0.1 : -0.5 - 0.2 * air;
    armL.rotation.z = -0.14 - Math.abs(sw) * 0.05 * moveAmt;
    armR.rotation.x = P.grounded ? -armSwing * 0.42 - 0.38 : -0.75;
    armR.rotation.z = 0.16 + Math.abs(sw) * 0.03 * moveAmt;
    // 头随步行轻微点动、朝镜头方向略回看
    head.rotation.x = -body.rotation.x * 0.7 + Math.sin(t * 1.6) * 0.012 + (P.grounded ? cw * 0.02 * moveAmt : -0.06);
    head.rotation.y = Math.sin(t * 0.5) * 0.05 + (P.moving ? 0 : clamp((orbit.yaw - P.yaw) * 0.0, -0.2, 0.2));
    // 呼吸
    body.scale.y = 1 + Math.sin(t * 1.9) * 0.004;
    // 靴：交替
    const lift = (ph) => Math.max(0, Math.sin(ph)) * 0.14 * moveAmt;
    bootL.position.z = sw * 0.26 * moveAmt; bootL.position.y = lift(P.walkPhase) * (P.grounded ? 1 : 0) + air * 0.08;
    bootR.position.z = -sw * 0.26 * moveAmt; bootR.position.y = lift(P.walkPhase + Math.PI) * (P.grounded ? 1 : 0) + air * 0.05;
    bootL.rotation.x = -Math.max(0, cw) * 0.25 * moveAmt - air * 0.3;
    bootR.rotation.x = -Math.max(0, -cw) * 0.25 * moveAmt - air * 0.3;

    // 根节点位置与朝向
    root.position.copy(P.pos);
    root.rotation.y = P.yaw;

    // 镜头
    const cam = updateCamera(dt);
    // 标题 / 暂停：镜头缓慢环绕
    if (!P.enabled) {
      // 不覆盖用户拖动
    }
    return cam;
  }

  function reset() {
    P.pos.set(WORLD_META.spawn[0], 0, WORLD_META.spawn[1]);
    P.pos.y = groundY(P.pos.x, P.pos.z);
    P.vel.set(0, 0, 0); P.vy = 0; P.grounded = true; P.speed = 0; P.stepAcc = 0;
    P.orbit.yaw = WORLD_META.spawnLook; P.orbit.pitch = 0.34; P.orbit.targetDist = 9.2; P.orbit.dist = 9.2; P._orbitT = 0;
    P.yaw = WORLD_META.spawnLook + Math.PI; P.camInit = false;
    for (const k in keys) keys[k] = false;
  }
  function setEnabled(on) {
    P.enabled = !!on;
    if (!on) { for (const k in keys) keys[k] = false; P.vel.set(0, 0, 0); }
  }
  // 标题屏：让角色/镜头从略高处缓缓绕行（由 main 调用）
  function idleOrbit(dt) {
    if (P.enabled) return;
    // 标题屏：镜头在出生视角左右缓缓摆动（约 ±30°），不绕到墙后
    P._orbitT = (P._orbitT || 0) + dt;
    P.orbit.yaw = WORLD_META.spawnLook + Math.sin(P._orbitT * 0.17) * 0.52;
    P.orbit.pitch = 0.34 + Math.sin(P._orbitT * 0.11 + 1.0) * 0.05;
  }

  return {
    root, body, head, armL, armR, bootL, bootR,
    P, orbit, keys, update, reset, setEnabled, idleOrbit, updateCamera,
    get pos() { return P.pos; },
    get enabled() { return P.enabled; }
  };
}
