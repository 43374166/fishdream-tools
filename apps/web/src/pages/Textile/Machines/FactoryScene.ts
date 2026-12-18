import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

type SceneMachine = Pick<
  Api.Textile.Machine,
  | "machineNo"
  | "model"
  | "status"
  | "currentOrderNo"
  | "employeeIds"
  | "id"
>;

export type CameraView = "overview" | "top" | "front" | "side";

type Options = {
  isMobile: boolean;
  onSelect: (machineNo: number | null) => void;
};

type Visual = {
  group: THREE.Group;
  body: THREE.Mesh;
  strip: THREE.Mesh;
  ring: THREE.Mesh;
  ringMaterial: THREE.MeshBasicMaterial;
  light: THREE.Mesh;
  lightMaterial: THREE.MeshStandardMaterial;
  spools: THREE.Object3D[];
  labelTexture: THREE.Texture;
  status: string;
};

const STATUS_HEX: Record<string, string> = {
  running: "#22c55e",
  idle: "#64748b",
  fault: "#ef4444",
  maintenance: "#f59e0b",
};

const ZONE_LAYOUT = [
  { model: 234, z: -9.4, spacing: 4.4 },
  { model: 216, z: 0, spacing: 3.9 },
  { model: 320, z: 9.4, spacing: 7.0 },
];

const FLOOR_WIDTH = 84;
const FLOOR_DEPTH = 32;

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function machineLabelTexture(no: number, model: number, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  roundRect(ctx, 8, 8, 240, 112, 26);
  ctx.fillStyle = "rgba(7,17,31,0.88)";
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(35, 38, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f8fafc";
  ctx.font = '800 52px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(no).padStart(2, "0"), 128, 56);

  ctx.fillStyle = "#94a3b8";
  ctx.font = '600 24px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText(`${model} 锭`, 128, 96);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function zoneLabelTexture(text: string, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = color;
  ctx.fillRect(0, 34, 8, 28);
  ctx.font = '800 38px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(226,232,240,0.92)";
  ctx.fillText(text, 26, 50);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export class FactoryScene {
  private container: HTMLElement;
  private options: Options;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private machineLayer = new THREE.Group();
  private machines: SceneMachine[] = [];
  private visuals = new Map<number, Visual>();
  private selectedNo: number | null = null;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDown = { x: 0, y: 0, t: 0 };
  private frame = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private stopped = false;
  private machineKey = "";
  private resizeObserver?: ResizeObserver;
  private targetCamera = new THREE.Vector3(38, 34, 50);
  private targetLook = new THREE.Vector3(0, 1.2, 0);
  private tweening = false;
  private view: CameraView = "overview";
  private portrait = false;

  private bodyMaterials: Record<string, THREE.MeshStandardMaterial> = {};
  private accentMaterials: Record<string, THREE.MeshStandardMaterial> = {};
  private metalMaterial: THREE.MeshStandardMaterial;
  private darkMetalMaterial: THREE.MeshStandardMaterial;
  private threadMaterial: THREE.MeshStandardMaterial;
  private screenMaterial: THREE.MeshStandardMaterial;

  private geo = {
    base: new THREE.BoxGeometry(2.34, 0.24, 3.02),
    body: new THREE.BoxGeometry(1.9, 1.2, 2.5),
    post: new THREE.BoxGeometry(0.12, 2.7, 0.12),
    beam: new THREE.BoxGeometry(2.12, 0.12, 0.12),
    rail: new THREE.BoxGeometry(1.95, 0.1, 0.1),
    bobbin: new THREE.CylinderGeometry(0.11, 0.11, 0.44, 10),
    bobbinMark: new THREE.BoxGeometry(0.035, 0.36, 0.035),
    spool: new THREE.CylinderGeometry(0.22, 0.22, 0.56, 12),
    spoolMark: new THREE.BoxGeometry(0.05, 0.42, 0.05),
    panel: new THREE.BoxGeometry(0.66, 0.76, 0.1),
    screen: new THREE.PlaneGeometry(0.42, 0.27),
    light: new THREE.SphereGeometry(0.085, 10, 10),
    ring: new THREE.RingGeometry(1.42, 1.66, 36),
    strip: new THREE.BoxGeometry(1.9, 0.08, 0.06),
    hit: new THREE.BoxGeometry(3.4, 5.0, 4.2),
    pillar: new THREE.BoxGeometry(0.5, 6.4, 0.5),
  };

  constructor(container: HTMLElement, options: Options) {
    this.container = container;
    this.options = options;
    this.container.innerHTML = "";

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 300);
    this.camera.position.copy(this.targetCamera);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !options.isMobile,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, options.isMobile ? 1.4 : 1.8)
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !options.isMobile;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.display = "block";
    this.container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x060d19);
    this.scene.fog = new THREE.Fog(0x060d19, 85, 170);

    this.metalMaterial = new THREE.MeshStandardMaterial({
      color: 0x8fa3b8,
      metalness: 0.82,
      roughness: 0.34,
    });
    this.darkMetalMaterial = new THREE.MeshStandardMaterial({
      color: 0x243247,
      metalness: 0.65,
      roughness: 0.5,
    });
    this.threadMaterial = new THREE.MeshStandardMaterial({
      color: 0x9fd8e8,
      metalness: 0.1,
      roughness: 0.45,
      emissive: 0x0b3a46,
      emissiveIntensity: 0.4,
    });
    this.screenMaterial = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.1,
      metalness: 0.2,
      roughness: 0.2,
    });

    Object.keys(STATUS_HEX).forEach((status) => {
      const color = new THREE.Color(STATUS_HEX[status]);
      this.bodyMaterials[status] = new THREE.MeshStandardMaterial({
        color: color.clone().multiplyScalar(0.24),
        metalness: 0.5,
        roughness: 0.42,
        emissive: color.clone().multiplyScalar(0.08),
        emissiveIntensity: 0.55,
      });
      this.accentMaterials[status] = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.25,
        metalness: 0.3,
        roughness: 0.3,
      });
    });

    this.scene.add(this.machineLayer);
    this.buildEnvironment();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.9;
    this.controls.panSpeed = 0.8;
    this.controls.minDistance = 16;
    this.controls.maxDistance = 120;
    this.controls.minPolarAngle = 0.12;
    this.controls.maxPolarAngle = Math.PI / 2.06;
    this.controls.target.copy(this.targetLook);
    this.controls.addEventListener("start", () => {
      this.tweening = false;
    });

    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.addEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.addEventListener("contextmenu", this.preventDefault);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();

    document.addEventListener("visibilitychange", this.onVisibility);
    this.animate();
  }

  private buildEnvironment() {
    const hemi = new THREE.HemisphereLight(0x9cc9ff, 0x07111f, 0.95);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(24, 46, 26);
    key.castShadow = !this.options.isMobile;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 140;
    key.shadow.camera.left = -55;
    key.shadow.camera.right = 55;
    key.shadow.camera.top = 45;
    key.shadow.camera.bottom = -45;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rim.position.set(-36, 18, -28);
    this.scene.add(rim);

    const cyan = new THREE.PointLight(0x22d3ee, 26, 60, 2);
    cyan.position.set(-18, 10, -6);
    this.scene.add(cyan);

    const violet = new THREE.PointLight(0x8b5cf6, 18, 55, 2);
    violet.position.set(24, 9, 10);
    this.scene.add(violet);

    // 地面
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(FLOOR_WIDTH, 0.3, FLOOR_DEPTH),
      new THREE.MeshStandardMaterial({
        color: 0x0a1626,
        metalness: 0.25,
        roughness: 0.86,
      })
    );
    floor.position.y = -0.15;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(FLOOR_WIDTH, 42, 0x1b3b52, 0x112434);
    grid.scale.z = FLOOR_DEPTH / FLOOR_WIDTH;
    grid.position.y = 0.012;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.55;
    this.scene.add(grid);

    // 三个机型分区地台 + 地面标签
    ZONE_LAYOUT.forEach((zone) => {
      const color =
        zone.model === 234 ? "#2dd4bf" : zone.model === 216 ? "#38bdf8" : "#a78bfa";
      const slab = new THREE.Mesh(
        new THREE.PlaneGeometry(FLOOR_WIDTH - 4, 7.2),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(color),
          transparent: true,
          opacity: 0.045,
          depthWrite: false,
        })
      );
      slab.rotation.x = -Math.PI / 2;
      slab.position.set(0, 0.018, zone.z);
      this.scene.add(slab);

      const borderPoints = [
        new THREE.Vector3(-(FLOOR_WIDTH - 4) / 2, 0.024, zone.z - 3.6),
        new THREE.Vector3((FLOOR_WIDTH - 4) / 2, 0.024, zone.z - 3.6),
        new THREE.Vector3((FLOOR_WIDTH - 4) / 2, 0.024, zone.z + 3.6),
        new THREE.Vector3(-(FLOOR_WIDTH - 4) / 2, 0.024, zone.z + 3.6),
      ];
      const border = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(borderPoints),
        new THREE.LineBasicMaterial({
          color: new THREE.Color(color),
          transparent: true,
          opacity: 0.32,
        })
      );
      this.scene.add(border);

      const label = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 2.1),
        new THREE.MeshBasicMaterial({
          map: zoneLabelTexture(
            `${zone.model} 锭机型 · ${zone.model === 234 ? 13 : zone.model === 216 ? 18 : 6} 台`,
            color
          ),
          transparent: true,
          depthWrite: false,
        })
      );
      label.rotation.x = -Math.PI / 2;
      label.position.set(-29, 0.032, zone.z + 3.55);
      this.scene.add(label);
    });

    // 主通道标线
    [-4.7, 4.7].forEach((z) => {
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(FLOOR_WIDTH - 8, 0.012, 0.06),
        new THREE.MeshBasicMaterial({
          color: 0x2dd4bf,
          transparent: true,
          opacity: 0.16,
        })
      );
      line.position.set(0, 0.022, z);
      this.scene.add(line);
    });

    // 厂房立柱
    const pillarPositions = [
      [-41, -14.5],
      [41, -14.5],
      [-41, 14.5],
      [41, 14.5],
      [-20, -14.5],
      [20, -14.5],
      [-20, 14.5],
      [20, 14.5],
    ];
    pillarPositions.forEach(([x, z]) => {
      const pillar = new THREE.Mesh(this.geo.pillar, this.darkMetalMaterial);
      pillar.position.set(x, 3.2, z);
      this.scene.add(pillar);
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.06, 0.56),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee })
      );
      cap.position.set(x, 6.44, z);
      this.scene.add(cap);
    });
  }

  setMachines(machines: SceneMachine[]) {
    const key = machines
      .map((item) => `${item.machineNo}:${item.model}`)
      .sort()
      .join(",");
    this.machines = machines;

    if (key !== this.machineKey) {
      this.machineKey = key;
      this.rebuildMachines();
    } else {
      machines.forEach((machine) => {
        const visual = this.visuals.get(machine.machineNo);
        if (visual && visual.status !== machine.status) {
          this.applyStatus(visual, machine.status);
        }
      });
    }
    this.applySelection();
  }

  private rebuildMachines() {
    this.visuals.forEach((visual) => {
      this.machineLayer.remove(visual.group);
      visual.ringMaterial.dispose();
      visual.lightMaterial.dispose();
      visual.labelTexture.dispose();
      visual.group.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.isMesh && mesh.material && mesh.material !== this.metalMaterial) {
          const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          materials.forEach((material) => {
            if (
              material !== this.metalMaterial &&
              material !== this.darkMetalMaterial &&
              material !== this.threadMaterial &&
              material !== this.screenMaterial &&
              !Object.values(this.bodyMaterials).includes(material as any) &&
              !Object.values(this.accentMaterials).includes(material as any)
            ) {
              material.dispose();
            }
          });
        }
      });
    });
    this.visuals.clear();

    ZONE_LAYOUT.forEach((zone) => {
      const zoneMachines = this.machines
        .filter((machine) => Number(machine.model) === zone.model)
        .sort((a, b) => a.machineNo - b.machineNo);
      const startX = -((zoneMachines.length - 1) * zone.spacing) / 2;

      zoneMachines.forEach((machine, index) => {
        const x = startX + index * zone.spacing;
        const visual = this.buildMachine(machine, x, zone.z);
        this.visuals.set(machine.machineNo, visual);
        this.machineLayer.add(visual.group);
      });
    });
  }

  private buildMachine(machine: SceneMachine, x: number, z: number): Visual {
    const status = machine.status || "idle";
    const statusColor = new THREE.Color(STATUS_HEX[status] || STATUS_HEX.idle);
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const base = new THREE.Mesh(this.geo.base, this.darkMetalMaterial);
    base.position.y = 0.12;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const body = new THREE.Mesh(
      this.geo.body,
      this.bodyMaterials[status] || this.bodyMaterials.idle
    );
    body.position.y = 0.84;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // 四根立柱 + 上下横梁，形成纺机框架
    [-0.92, 0.92].forEach((px) => {
      [-1.05, 1.05].forEach((pz) => {
        const post = new THREE.Mesh(this.geo.post, this.metalMaterial);
        post.position.set(px, 1.55, pz);
        group.add(post);
      });
    });
    [-1.05, 1.05].forEach((pz) => {
      const beam = new THREE.Mesh(this.geo.beam, this.metalMaterial);
      beam.position.set(0, 2.9, pz);
      group.add(beam);
    });
    [-1.05, 1.05].forEach((pz) => {
      const rail = new THREE.Mesh(this.geo.rail, this.metalMaterial);
      rail.position.set(0, 2.15, pz);
      group.add(rail);
    });

    // 后部纱架：8 个锭子 + 2 个大纱筒
    const spools: THREE.Object3D[] = [];
    [-0.66, -0.22, 0.22, 0.66].forEach((bx) => {
      [-1.05, -0.6].forEach((bz) => {
        const bobbin = new THREE.Mesh(this.geo.bobbin, this.threadMaterial);
        bobbin.position.set(bx, 2.55, bz);
        group.add(bobbin);
        const mark = new THREE.Mesh(this.geo.bobbinMark, this.metalMaterial);
        mark.position.set(bx + 0.1, 2.55, bz);
        group.add(mark);
        spools.push(bobbin);
      });
    });

    [-0.55, 0.55].forEach((sx) => {
      const spool = new THREE.Mesh(this.geo.spool, this.threadMaterial);
      spool.position.set(sx, 1.72, -1.22);
      group.add(spool);
      const mark = new THREE.Mesh(this.geo.spoolMark, this.metalMaterial);
      mark.position.set(sx + 0.16, 1.72, -1.22);
      group.add(mark);
      spools.push(spool);
    });

    // 控制面板 + 状态灯
    const panel = new THREE.Mesh(this.geo.panel, this.darkMetalMaterial);
    panel.position.set(0.66, 1.2, 1.28);
    group.add(panel);

    const screen = new THREE.Mesh(this.geo.screen, this.screenMaterial);
    screen.position.set(0.66, 1.26, 1.336);
    group.add(screen);

    const lightMaterial = new THREE.MeshStandardMaterial({
      color: statusColor,
      emissive: statusColor,
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.1,
    });
    const light = new THREE.Mesh(this.geo.light, lightMaterial);
    light.position.set(0.66, 1.75, 1.33);
    group.add(light);

    const strip = new THREE.Mesh(
      this.geo.strip,
      this.accentMaterials[status] || this.accentMaterials.idle
    );
    strip.position.set(0, 0.34, 1.29);
    group.add(strip);

    const ringMaterial = new THREE.MeshBasicMaterial({
      color: statusColor,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.geo.ring, ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.026;
    group.add(ring);

    // 点击热区：透明但可被 raycast 命中
    const hit = new THREE.Mesh(
      this.geo.hit,
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    hit.position.y = 2.15;
    group.add(hit);

    const labelTexture = machineLabelTexture(
      machine.machineNo,
      Number(machine.model),
      "#22d3ee"
    );
    const label = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: labelTexture,
        transparent: true,
        depthWrite: false,
      })
    );
    label.scale.set(1.9, 0.95, 1);
    label.position.set(0, 4.15, 0);
    group.add(label);

    const visual: Visual = {
      group,
      body,
      strip,
      ring,
      ringMaterial,
      light,
      lightMaterial,
      spools,
      labelTexture,
      status,
    };
    group.traverse((object) => {
      object.userData.machineNo = machine.machineNo;
    });
    return visual;
  }

  private applyStatus(visual: Visual, status: string) {
    const normalized = STATUS_HEX[status] ? status : "idle";
    const color = new THREE.Color(STATUS_HEX[normalized]);
    visual.status = normalized;
    visual.body.material =
      this.bodyMaterials[normalized] || this.bodyMaterials.idle;
    visual.strip.material =
      this.accentMaterials[normalized] || this.accentMaterials.idle;
    visual.ringMaterial.color.copy(color);
    visual.lightMaterial.color.copy(color);
    visual.lightMaterial.emissive.copy(color);
    visual.lightMaterial.emissiveIntensity = 1.6;
  }

  private applySelection() {
    this.visuals.forEach((visual, no) => {
      const selected = this.selectedNo === no;
      visual.group.scale.setScalar(selected ? 1.035 : 1);
      visual.ringMaterial.opacity = selected ? 0.95 : 0.36;
      visual.ring.scale.setScalar(selected ? 1.12 : 1);
    });
  }

  setSelected(no: number | null) {
    this.selectedNo = no;
    this.applySelection();
  }

  setView(view: CameraView) {
    this.view = view;
    const portrait =
      this.container.clientWidth / Math.max(1, this.container.clientHeight) < 0.85;
    this.portrait = portrait;

    // 俯视时把相机 up 改成水平轴，否则正上方看下去会和默认 up 平行，
    // 画面会被上一次的相机滚转角带偏。竖屏下让 up 指向 +X，
    // 把 84m 的长边转到屏幕竖向，可以显著放大整厂视野。
    if (view === "top") {
      this.camera.up.set(portrait ? 1 : 0, 0, portrait ? 0 : -1);
      this.camera.fov = 42;
    } else {
      this.camera.up.set(0, 1, 0);
      this.camera.fov = 42;
    }
    this.camera.updateProjectionMatrix();

    const presets: Record<CameraView, { pos: THREE.Vector3; look: THREE.Vector3 }> = {
      overview: portrait
        ? {
            // 竖屏时从厂房长边看过去：屏幕横向只容纳 32m 的进深，
            // 37 台机台沿视线方向纵深排列，比“把 84m 宽厂房硬塞进手机”清楚得多。
            pos: new THREE.Vector3(74, 48, 22),
            look: new THREE.Vector3(0, 0, 2),
          }
        : {
            pos: new THREE.Vector3(38, 34, 50),
            look: new THREE.Vector3(0, 1.2, 0),
          },
      top: portrait
        ? {
            pos: new THREE.Vector3(0.01, 110, 0.12),
            look: new THREE.Vector3(0, 0, 0),
          }
        : {
            pos: new THREE.Vector3(0.01, 82, 0.12),
            look: new THREE.Vector3(0, 0, 0),
          },
      front: {
        pos: new THREE.Vector3(0, 15, portrait ? 66 : 58),
        look: new THREE.Vector3(0, 2.2, 0),
      },
      side: {
        pos: new THREE.Vector3(portrait ? 70 : 56, 18, portrait ? 0 : 18),
        look: new THREE.Vector3(0, 1.6, 0),
      },
    };
    const preset = presets[view];
    this.targetCamera.copy(preset.pos);
    this.targetLook.copy(preset.look);
    this.tweening = true;
  }

  private resize = () => {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const portrait = width / height < 0.85;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);

    if (portrait !== this.portrait) {
      this.portrait = portrait;
      // 横竖屏切换后重新取景，否则竖屏相机在横屏下会只看到一小块
      this.setView(this.view);
    }
  };

  private onPointerDown = (event: PointerEvent) => {
    this.pointerDown = { x: event.clientX, y: event.clientY, t: performance.now() };
  };

  private onPointerUp = (event: PointerEvent) => {
    const dx = event.clientX - this.pointerDown.x;
    const dy = event.clientY - this.pointerDown.y;
    if (Math.hypot(dx, dy) > 7) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const hits = this.raycaster.intersectObjects(this.machineLayer.children, true);
    if (!hits.length) {
      this.options.onSelect(null);
      return;
    }
    let object: THREE.Object3D | null = hits[0].object;
    while (object && object.userData.machineNo === undefined) {
      object = object.parent;
    }
    const machineNo = object?.userData.machineNo;
    this.options.onSelect(typeof machineNo === "number" ? machineNo : null);
  };

  private preventDefault = (event: Event) => event.preventDefault();

  private onVisibility = () => {
    if (document.hidden) {
      this.stopped = true;
      cancelAnimationFrame(this.frame);
    } else if (this.stopped) {
      this.stopped = false;
      this.clock.getDelta();
      this.animate();
    }
  };

  private animate = () => {
    if (this.stopped) return;
    this.frame = requestAnimationFrame(this.animate);
    const delta = Math.min(0.05, this.clock.getDelta());
    this.elapsed += delta;

    this.visuals.forEach((visual) => {
      if (visual.status === "running") {
        visual.spools.forEach((spool) => {
          spool.rotation.y += delta * 2.8;
        });
        visual.ringMaterial.opacity =
          0.34 + Math.sin(this.elapsed * 2.2 + visual.group.position.x) * 0.1;
      } else if (visual.status === "fault") {
        const pulse = 0.55 + Math.abs(Math.sin(this.elapsed * 4.2)) * 0.9;
        visual.lightMaterial.emissiveIntensity = pulse;
        visual.ringMaterial.opacity = 0.25 + pulse * 0.18;
      } else if (visual.status === "maintenance") {
        visual.lightMaterial.emissiveIntensity =
          0.8 + Math.sin(this.elapsed * 1.8) * 0.35;
      } else {
        visual.lightMaterial.emissiveIntensity = 0.55;
      }
      if (this.selectedNo === visual.group.userData.machineNo) {
        visual.ringMaterial.opacity = 0.95;
      }
    });

    if (this.tweening) {
      this.camera.position.lerp(this.targetCamera, 0.09);
      this.controls.target.lerp(this.targetLook, 0.09);
      if (
        this.camera.position.distanceTo(this.targetCamera) < 0.12 &&
        this.controls.target.distanceTo(this.targetLook) < 0.08
      ) {
        this.camera.position.copy(this.targetCamera);
        this.controls.target.copy(this.targetLook);
        this.tweening = false;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.stopped = true;
    cancelAnimationFrame(this.frame);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.resizeObserver?.disconnect();
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.removeEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.removeEventListener("contextmenu", this.preventDefault);
    this.controls.dispose();

    this.visuals.forEach((visual) => {
      visual.ringMaterial.dispose();
      visual.lightMaterial.dispose();
      visual.labelTexture.dispose();
    });
    this.visuals.clear();

    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((material) => {
          const anyMaterial = material as any;
          if (anyMaterial.map) anyMaterial.map.dispose();
          material.dispose();
        });
      }
    });
    this.scene.clear();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
