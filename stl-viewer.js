
import * as THREE from "https://esm.sh/three@0.160.0";
import { OrbitControls } from "https://esm.sh/three@0.160.0/examples/jsm/controls/OrbitControls.js";
import { STLLoader } from "https://esm.sh/three@0.160.0/examples/jsm/loaders/STLLoader.js";

let scene, camera, renderer, controls;
let currentModel = null;
let animationId = null;
let viewerRoot = null;
let viewerArea = null;
let dimensionBox = null;
let measurementMode = false;
let firstPoint = null;
let firstMarker = null;
let measurementObjects = [];
let measurementLabels = [];
let raycaster = new THREE.Raycaster();
let resizeObserver = null;
let resizeHandler = null;
let canvasClickHandler = null;

// ===============================
// INITIALIZE VIEWER
// ===============================

function initializeViewer(container) {
  if (!container) return;

  if (animationId) cancelAnimationFrame(animationId);
  if (resizeHandler) {
    window.removeEventListener("resize", resizeHandler);
  }
  if (resizeObserver) {
    resizeObserver.disconnect();
  }

  if (renderer) {
    renderer.dispose();
  }

  currentModel = null;
  dimensionBox = null;
  measurementObjects = [];
  measurementLabels = [];
  firstPoint = null;
  firstMarker = null;
  measurementMode = false;

  container.innerHTML = "";

  container.style.position = "relative";
  container.style.width = "100%";
  container.style.minHeight = "420px";

  viewerRoot = document.createElement("div");
  viewerRoot.style.cssText = `
    position:relative;
    width:100%;
    min-height:420px;
    background:#f0f5f2;
    border-radius:12px;
    overflow:hidden;
  `;

  viewerRoot.innerHTML = `
    <div id="stlToolbar" style="
      display:flex;
      flex-wrap:wrap;
      gap:7px;
      padding:10px;
      background:#ffffff;
      border-bottom:1px solid #dce8df;
      position:relative;
      z-index:5;
    ">
      <button id="stlMeasureBtn" style="
        background:#168052;color:white;border:0;
        padding:9px 13px;border-radius:7px;
        font-weight:bold;cursor:pointer;
      ">📏 قياس</button>

      <button id="stlClearBtn" style="
        background:#e8f1eb;color:#16633e;border:0;
        padding:9px 13px;border-radius:7px;cursor:pointer;
      ">مسح القياسات</button>

      <button id="stlDimensionsBtn" style="
        background:#e8f1eb;color:#16633e;border:0;
        padding:9px 13px;border-radius:7px;cursor:pointer;
      ">الأبعاد</button>

      <button id="stlResetBtn" style="
        background:#e8f1eb;color:#16633e;border:0;
        padding:9px 13px;border-radius:7px;cursor:pointer;
      ">إعادة العرض</button>

      <button id="stlFullscreenBtn" style="
        background:#16633e;color:white;border:0;
        padding:9px 13px;border-radius:7px;cursor:pointer;
      ">⛶ ملء الشاشة</button>
    </div>

    <div id="stlDimensions" style="
      position:absolute;
      top:65px;
      left:10px;
      z-index:4;
      background:rgba(255,255,255,.95);
      border:1px solid #cbdccf;
      border-radius:9px;
      padding:10px 13px;
      color:#145c38;
      font-size:13px;
      line-height:2;
      box-shadow:0 2px 8px #0001;
    ">
      <b>أبعاد المجسم</b>
      <div id="stlDimX">X: -- mm</div>
      <div id="stlDimY">Y: -- mm</div>
      <div id="stlDimZ">Z: -- mm</div>
    </div>

    <div id="stlViewerArea" style="
      width:100%;
      height:420px;
      position:relative;
      overflow:hidden;
    "></div>

    <div id="stlMeasureInfo" style="
      padding:10px;
      background:white;
      color:#16633e;
      font-size:13px;
      text-align:center;
    ">
      جاهز لعرض المجسم
    </div>
  `;

  container.appendChild(viewerRoot);

  viewerArea = viewerRoot.querySelector("#stlViewerArea");

  scene = new THREE.Scene();
  scene.background = new THREE.Color("#f0f5f2");

  camera = new THREE.PerspectiveCamera(
    45,
    viewerArea.clientWidth / viewerArea.clientHeight,
    0.1,
    100000
  );

  camera.position.set(100, 100, 150);

  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false
  });

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio || 1, 2)
  );

  renderer.setSize(
    viewerArea.clientWidth,
    viewerArea.clientHeight
  );

  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";

  viewerArea.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enableZoom = true;
  controls.enablePan = true;

  scene.add(
    new THREE.AmbientLight(0xffffff, 1.5)
  );

  const light = new THREE.DirectionalLight(0xffffff, 2);
  light.position.set(100, 150, 100);
  scene.add(light);

  const grid = new THREE.GridHelper(
    200, 20, 0x16794b, 0xcbd8cf
  );
  scene.add(grid);

  // Animation
  function animate() {
    animationId = requestAnimationFrame(animate);

    controls.update();
    renderer.render(scene, camera);

    updateMeasurementLabels();
  }

  animate();

  // Resize
  resizeHandler = resizeViewer;
  window.addEventListener("resize", resizeHandler);

  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(resizeViewer);
    resizeObserver.observe(viewerArea);
  }

  // Toolbar buttons
  viewerRoot.querySelector("#stlMeasureBtn")
    .addEventListener("click", toggleMeasurement);

  viewerRoot.querySelector("#stlClearBtn")
    .addEventListener("click", clearMeasurements);

  viewerRoot.querySelector("#stlDimensionsBtn")
    .addEventListener("click", toggleDimensions);

  viewerRoot.querySelector("#stlResetBtn")
    .addEventListener("click", window.resetSTLView);

  viewerRoot.querySelector("#stlFullscreenBtn")
    .addEventListener("click", toggleFullscreen);

  canvasClickHandler = handleMeasurementClick;
  renderer.domElement.addEventListener(
    "click", canvasClickHandler
  );
}

// ===============================
// RESIZE
// ===============================

function resizeViewer() {
  if (!renderer || !camera || !viewerArea) return;

  const width = viewerArea.clientWidth;
  const height = viewerArea.clientHeight;

  if (!width || !height) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  renderer.setSize(width, height);
}

// ===============================
// FULL SCREEN
// ===============================

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await viewerRoot.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }

    setTimeout(() => {
      if (viewerArea) {
        viewerArea.style.height =
          document.fullscreenElement ? "calc(100vh - 125px)" : "420px";
      }
      resizeViewer();
    }, 100);

  } catch (error) {
    console.error("Fullscreen error:", error);
  }
}

// ===============================
// AUTOMATIC DIMENSIONS
// ===============================

function updateDimensions(geometry) {
  geometry.computeBoundingBox();

  const size = new THREE.Vector3();
  geometry.boundingBox.getSize(size);

  viewerRoot.querySelector("#stlDimX").textContent =
    `X: ${size.x.toFixed(2)} mm`;

  viewerRoot.querySelector("#stlDimY").textContent =
    `Y: ${size.y.toFixed(2)} mm`;

  viewerRoot.querySelector("#stlDimZ").textContent =
    `Z: ${size.z.toFixed(2)} mm`;

  // Bounding box around the model
  const box = new THREE.Box3().setFromObject(currentModel);

  dimensionBox = new THREE.Box3Helper(
    box,
    0x168052
  );

  scene.add(dimensionBox);
}

function toggleDimensions() {
  if (!dimensionBox) return;

  dimensionBox.visible = !dimensionBox.visible;

  viewerRoot.querySelector("#stlDimensions").style.display =
    dimensionBox.visible ? "block" : "none";
}

// ===============================
// MEASUREMENT TOOL
// ===============================

function toggleMeasurement() {
  if (!currentModel) {
    alert("حمّل مجسم STL أولاً");
    return;
  }

  measurementMode = !measurementMode;
  controls.enabled = !measurementMode;

  const button = viewerRoot.querySelector("#stlMeasureBtn");
  const info = viewerRoot.querySelector("#stlMeasureInfo");

  button.style.background = measurementMode
    ? "#d97706"
    : "#168052";

  button.textContent = measurementMode
    ? "إلغاء القياس"
    : "📏 قياس";

  info.textContent = measurementMode
    ? "اختر النقطة الأولى ثم النقطة الثانية على سطح المجسم"
    : "تم إيقاف أداة القياس";

  firstPoint = null;

  if (firstMarker) {
    scene.remove(firstMarker);
    firstMarker.geometry.dispose();
    firstMarker.material.dispose();
    firstMarker = null;
  }
}

function handleMeasurementClick(event) {
  if (!measurementMode || !currentModel) return;

  const rect = renderer.domElement.getBoundingClientRect();

  const mouse = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1
  );

  raycaster.setFromCamera(mouse, camera);

  const hits = raycaster.intersectObject(currentModel, false);

  if (!hits.length) return;

  const point = hits[0].point.clone();

  if (!firstPoint) {
    firstPoint = point;

    firstMarker = createMarker(point, 0xff9900);

    viewerRoot.querySelector("#stlMeasureInfo").textContent =
      "تم تحديد النقطة الأولى، اختر النقطة الثانية";

    return;
  }

  const secondMarker = createMarker(point, 0x168052);

  const distance = firstPoint.distanceTo(point);

  const points = [
    firstPoint.clone(),
    point.clone()
  ];

  const lineGeometry = new THREE.BufferGeometry()
    .setFromPoints(points);

  const lineMaterial = new THREE.LineBasicMaterial({
    color: 0xff7700,
    linewidth: 2
  });

  const line = new THREE.Line(
    lineGeometry,
    lineMaterial
  );

  scene.add(line);

  const middle = firstPoint.clone().add(point).multiplyScalar(0.5);

  const label = document.createElement("div");
  label.textContent = `${distance.toFixed(2)} mm`;

  label.style.cssText = `
    position:absolute;
    z-index:10;
    background:#16633e;
    color:white;
    padding:5px 9px;
    border-radius:6px;
    font-size:12px;
    font-weight:bold;
    pointer-events:none;
    white-space:nowrap;
  `;

  viewerArea.appendChild(label);

  measurementLabels.push({
    element: label,
    position: middle
  });

  measurementObjects.push(
    line, secondMarker
  );

  viewerRoot.querySelector("#stlMeasureInfo").textContent =
    `المسافة بين النقطتين: ${distance.toFixed(2)} mm`;

  scene.remove(firstMarker);
  firstMarker.geometry.dispose();
  firstMarker.material.dispose();

  firstMarker = null;
  firstPoint = null;
}

function createMarker(position, color) {
  const geometry = new THREE.SphereGeometry(0.8, 16, 16);

  const material = new THREE.MeshBasicMaterial({
    color: color,
    depthTest: false
  });

  const marker = new THREE.Mesh(geometry, material);

  marker.position.copy(position);
  marker.renderOrder = 10;

  scene.add(marker);

  return marker;
}

// Keep measurement labels above their 3D positions
function updateMeasurementLabels() {
  if (!camera || !viewerArea) return;

  measurementLabels.forEach(item => {
    const projected = item.position.clone().project(camera);

    const x = (projected.x * 0.5 + 0.5) *
      viewerArea.clientWidth;

    const y = (-projected.y * 0.5 + 0.5) *
      viewerArea.clientHeight;

    item.element.style.left = `${x}px`;
    item.element.style.top = `${y}px`;
    item.element.style.display =
      projected.z > 1 ? "none" : "block";
  });
}

function clearMeasurements() {
  if (!scene) return;

  if (firstMarker) {
    scene.remove(firstMarker);
    firstMarker.geometry.dispose();
    firstMarker.material.dispose();
    firstMarker = null;
  }

  firstPoint = null;

  measurementObjects.forEach(object => {
    scene.remove(object);

    if (object.geometry) object.geometry.dispose();
    if (object.material) object.material.dispose();
  });

  measurementObjects = [];

  measurementLabels.forEach(item => {
    item.element.remove();
  });

  measurementLabels = [];

  if (measurementMode) {
    viewerRoot.querySelector("#stlMeasureInfo").textContent =
      "تم مسح القياسات، اختر نقطتين جديدتين";
  } else {
    viewerRoot.querySelector("#stlMeasureInfo").textContent =
      "تم مسح جميع القياسات";
  }
}

// ===============================
// LOAD STL
// ===============================

window.showSTL = function(fileUrl, containerId = "stlCanvas") {
  const container = document.getElementById(containerId);

  if (!container) return;

  initializeViewer(container);

  const loader = new STLLoader();

  loader.load(
    fileUrl,

    function(geometry) {
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();

      const material = new THREE.MeshStandardMaterial({
        color: 0x168052,
        metalness: 0.25,
        roughness: 0.45
      });

      currentModel = new THREE.Mesh(
        geometry,
        material
      );

      const center = new THREE.Vector3();

      geometry.boundingBox.getCenter(center);

      currentModel.position.sub(center);

      scene.add(currentModel);

      updateDimensions(geometry);

      const size = new THREE.Vector3();
      geometry.boundingBox.getSize(size);

      const maxDimension = Math.max(
        size.x, size.y, size.z
      );

      const distance = maxDimension * 2.5;

      camera.position.set(
        distance,
        distance,
        distance
      );

      controls.target.set(0, 0, 0);
      controls.update();

      viewerRoot.querySelector("#stlMeasureInfo").textContent =
        "تم تحميل المجسم بنجاح";
    },

    undefined,

    function(error) {
      console.error("STL loading error:", error);

      viewerRoot.querySelector("#stlMeasureInfo").textContent =
        "تعذر تحميل نموذج STL";
    }
  );
};

// ===============================
// RESET VIEW
// ===============================

window.resetSTLView = function() {
  if (!camera || !controls || !currentModel) return;

  const box = new THREE.Box3().setFromObject(currentModel);
  const size = new THREE.Vector3();
  box.getSize(size);

  const distance = Math.max(
    size.x, size.y, size.z
  ) * 2.5;

  camera.position.set(
    distance,
    distance,
    distance
  );

  controls.target.set(0, 0, 0);
  controls.update();
};
