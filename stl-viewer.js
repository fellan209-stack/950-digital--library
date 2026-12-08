
import * as THREE from "https://esm.sh/three@0.160.0";
import { STLLoader } from "https://esm.sh/three@0.160.0/examples/jsm/loaders/STLLoader.js";
import { OrbitControls } from "https://esm.sh/three@0.160.0/examples/jsm/controls/OrbitControls.js";

/* ==========================================
   950 ENGINEERING LIBRARY
   FULL STL VIEWER + DIMENSION ANNOTATIONS
========================================== */

const loader = new STLLoader();

let viewer = null;
let currentModel = null;
let currentGeometry = null;
let measureMode = false;
let measurePoints = [];
let measureObjects = [];
let dimensionGroup = null;
let axesHelper = null;

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

/* ==========================================
   INITIALIZE VIEWER
========================================== */

function initializeViewer(containerId) {
  const container = document.getElementById(containerId);

  if (!container) {
    console.error("STL container not found:", containerId);
    return null;
  }

  if (viewer) disposeViewer();

  container.innerHTML = "";

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf0f5f2);

  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);

  const camera = new THREE.PerspectiveCamera(
    45, width / height, 0.01, 1000000
  );

  camera.position.set(120, 100, 140);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false
  });

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio || 1, 2)
  );

  renderer.setSize(width, height);
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(
    camera, renderer.domElement
  );

  controls.enableDamping = true;
  controls.dampingFactor = 0.07;

  scene.add(new THREE.AmbientLight(0xffffff, 1.45));

  const light1 = new THREE.DirectionalLight(0xffffff, 2.2);
  light1.position.set(100, 150, 100);
  scene.add(light1);

  const light2 = new THREE.DirectionalLight(0xffffff, 1);
  light2.position.set(-100, -50, -100);
  scene.add(light2);

  const grid = new THREE.GridHelper(
    200, 20, 0x9bb7a5, 0xd5e2d9
  );

  scene.add(grid);

  axesHelper = new THREE.AxesHelper(100);
  axesHelper.visible = true;
  scene.add(axesHelper);

  viewer = {
    container,
    scene,
    camera,
    renderer,
    controls,
    grid,
    animationId: null,
    resizeObserver: null
  };

  const thisViewer = viewer;

  function animate() {
    if (viewer !== thisViewer) return;

    thisViewer.animationId = requestAnimationFrame(animate);
    thisViewer.controls.update();

    thisViewer.renderer.render(
      thisViewer.scene,
      thisViewer.camera
    );
  }

  animate();

  if ("ResizeObserver" in window) {
    viewer.resizeObserver = new ResizeObserver(resizeViewer);
    viewer.resizeObserver.observe(container);
  } else {
    window.addEventListener("resize", resizeViewer);
  }

  renderer.domElement.addEventListener(
    "pointerdown",
    handleMeasurementClick
  );

  return viewer;
}

/* ==========================================
   DISPOSE VIEWER
========================================== */

function disposeMaterial(material) {
  if (!material) return;

  if (Array.isArray(material)) {
    material.forEach(m => m.dispose());
  } else {
    material.dispose();
  }
}

function disposeObjectGroup(group) {
  if (!group) return;

  group.traverse(object => {
    if (object.geometry) object.geometry.dispose();

    if (object.material) {
      disposeMaterial(object.material);

      if (object.material.map) {
        object.material.map.dispose();
      }
    }
  });
}

function disposeViewer() {
  if (!viewer) return;

  cancelAnimationFrame(viewer.animationId);

  if (viewer.resizeObserver) {
    viewer.resizeObserver.disconnect();
  } else {
    window.removeEventListener("resize", resizeViewer);
  }

  viewer.controls.dispose();

  if (currentModel) {
    viewer.scene.remove(currentModel);
    currentModel.geometry.dispose();
    disposeMaterial(currentModel.material);

    currentModel = null;
    currentGeometry = null;
  }

  clearMeasurements();

  if (dimensionGroup) {
    viewer.scene.remove(dimensionGroup);
    disposeObjectGroup(dimensionGroup);
    dimensionGroup = null;
  }

  if (axesHelper) {
    viewer.scene.remove(axesHelper);
    axesHelper.dispose();
    axesHelper = null;
  }

  viewer.renderer.dispose();
  viewer.renderer.domElement.remove();

  viewer = null;
}

/* ==========================================
   RESIZE VIEWER
========================================== */

function resizeViewer() {
  if (!viewer) return;

  const width = viewer.container.clientWidth;
  const height = viewer.container.clientHeight;

  if (!width || !height) return;

  viewer.camera.aspect = width / height;
  viewer.camera.updateProjectionMatrix();

  viewer.renderer.setSize(width, height);
}

document.addEventListener("fullscreenchange", () => {
  setTimeout(resizeViewer, 80);
});

/* ==========================================
   LOAD STL FILE
========================================== */

function showSTL(url, containerId = "stlCanvas") {
  const instance = initializeViewer(containerId);

  if (!instance) return;

  loader.load(
    url,

    geometry => {
      if (viewer !== instance) {
        geometry.dispose();
        return;
      }

      currentGeometry = geometry;

      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();

      const material = new THREE.MeshStandardMaterial({
        color: 0x1769AA,
        metalness: 0.25,
        roughness: 0.45
      });

      currentModel = new THREE.Mesh(geometry, material);

      const center = new THREE.Vector3();

      geometry.boundingBox.getCenter(center);

      currentModel.position.sub(center);

      viewer.scene.add(currentModel);

      fitCameraToModel();
      updateDimensions();
    },

    undefined,

    error => {
      console.error("STL loading error:", error);

      const container = document.getElementById(containerId);

      if (container) {
        container.innerHTML = `
          <div style="
            display:grid;
            place-items:center;
            height:100%;
            color:#b33;
            font-family:Arial;
          ">
            تعذر تحميل ملف STL
          </div>
        `;
      }
    }
  );
}

/* ==========================================
   CAMERA FIT
========================================== */

function fitCameraToModel() {
  if (!viewer || !currentGeometry) return;

  const size = new THREE.Vector3();

  currentGeometry.boundingBox.getSize(size);

  const maxDimension = Math.max(
    size.x, size.y, size.z, 1
  );

  const distance = maxDimension * 2.5;

  viewer.camera.position.set(
    distance,
    distance * 0.8,
    distance
  );

  viewer.controls.target.set(0, 0, 0);

  viewer.camera.near = Math.max(
    maxDimension / 10000, 0.001
  );

  viewer.camera.far = maxDimension * 100;

  viewer.camera.updateProjectionMatrix();
  viewer.controls.update();

  if (viewer.grid) {
    viewer.grid.scale.setScalar(
      Math.max(maxDimension / 200, 0.01)
    );
  }

  if (axesHelper) {
    axesHelper.scale.setScalar(
      Math.max(maxDimension / 100, 0.01)
    );
  }
}

/* ==========================================
   DIMENSION TEXT SPRITE
========================================== */

function createDimensionLabel(text, scale) {
  const canvas = document.createElement("canvas");

  canvas.width = 512;
  canvas.height = 128;

  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, 512, 128);

  ctx.fillStyle = "rgba(255,255,255,0.94)";
  ctx.fillRect(8, 8, 496, 112);

  ctx.strokeStyle = "#1769AA";
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = "#123c60";
  ctx.font = "bold 43px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillText(text, 256, 64);

  const texture = new THREE.CanvasTexture(canvas);

  texture.colorSpace = THREE.SRGBColorSpace;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false
  });

  const sprite = new THREE.Sprite(material);

  sprite.scale.set(
    scale * 0.95,
    scale * 0.24,
    1
  );

  sprite.renderOrder = 10;

  return sprite;
}

/* ==========================================
   DIMENSION LINE
========================================== */

function addDimensionLine(start, end, label, scale) {
  const color = 0x1769AA;

  const direction = new THREE.Vector3()
    .subVectors(end, start)
    .normalize();

  const length = start.distanceTo(end);

  const lineGeometry = new THREE.BufferGeometry()
    .setFromPoints([start, end]);

  const line = new THREE.Line(
    lineGeometry,
    new THREE.LineBasicMaterial({
      color,
      depthTest: false
    })
  );

  line.renderOrder = 8;
  dimensionGroup.add(line);

  const arrowLength = scale * 0.035;
  const arrowRadius = scale * 0.012;

  function addArrow(position, directionVector) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(
        arrowRadius,
        arrowLength,
        12
      ),
      new THREE.MeshBasicMaterial({
        color,
        depthTest: false
      })
    );

    cone.position.copy(position);

    cone.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      directionVector
    );

    cone.renderOrder = 9;

    dimensionGroup.add(cone);
  }

  addArrow(start, direction);
  addArrow(end, direction.clone().negate());

  const labelPosition = new THREE.Vector3()
    .addVectors(start, end)
    .multiplyScalar(0.5);

  const labelSprite = createDimensionLabel(
    label,
    scale
  );

  labelSprite.position.copy(labelPosition);
  labelSprite.position.add(
    new THREE.Vector3(0, scale * 0.045, 0)
  );

  dimensionGroup.add(labelSprite);

  return length;
}

/* ==========================================
   EXTENSION LINE
========================================== */

function addExtensionLine(start, end) {
  const geometry = new THREE.BufferGeometry()
    .setFromPoints([start, end]);

  const line = new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({
      color: 0x789b85,
      depthTest: false
    })
  );

  line.renderOrder = 7;

  dimensionGroup.add(line);
}

/* ==========================================
   DRAW DIMENSIONS ON MODEL
========================================== */

function drawModelDimensions(size) {
  if (!viewer) return;

  if (dimensionGroup) {
    viewer.scene.remove(dimensionGroup);
    disposeObjectGroup(dimensionGroup);
  }

  dimensionGroup = new THREE.Group();

  const hx = size.x / 2;
  const hy = size.y / 2;
  const hz = size.z / 2;

  const maxDimension = Math.max(
    size.x, size.y, size.z, 1
  );

  const offset = maxDimension * 0.22;

  // X DIMENSION

  const xStart = new THREE.Vector3(
    -hx, -hy - offset, hz
  );

  const xEnd = new THREE.Vector3(
    hx, -hy - offset, hz
  );

  addExtensionLine(
    new THREE.Vector3(-hx, -hy, hz),
    xStart
  );

  addExtensionLine(
    new THREE.Vector3(hx, -hy, hz),
    xEnd
  );

  addDimensionLine(
    xStart,
    xEnd,
    `X: ${size.x.toFixed(2)} mm`,
    maxDimension
  );

  // Y DIMENSION

  const yStart = new THREE.Vector3(
    hx + offset, -hy, hz
  );

  const yEnd = new THREE.Vector3(
    hx + offset, hy, hz
  );

  addExtensionLine(
    new THREE.Vector3(hx, -hy, hz),
    yStart
  );

  addExtensionLine(
    new THREE.Vector3(hx, hy, hz),
    yEnd
  );

  addDimensionLine(
    yStart,
    yEnd,
    `Y: ${size.y.toFixed(2)} mm`,
    maxDimension
  );

  // Z DIMENSION

  const zStart = new THREE.Vector3(
    hx + offset, -hy - offset, -hz
  );

  const zEnd = new THREE.Vector3(
    hx + offset, -hy - offset, hz
  );

  addExtensionLine(
    new THREE.Vector3(hx, -hy, -hz),
    zStart
  );

  addExtensionLine(
    new THREE.Vector3(hx, -hy, hz),
    zEnd
  );

  addDimensionLine(
    zStart,
    zEnd,
    `Z: ${size.z.toFixed(2)} mm`,
    maxDimension
  );

  // APPROXIMATE OUTER DIAMETER

  const averageXY = (size.x + size.y) / 2;

  if (
    averageXY > 0 &&
    Math.abs(size.x - size.y) / averageXY <= 0.05
  ) {
    const diameter = Math.max(size.x, size.y);

    const diameterStart = new THREE.Vector3(
      -hx, 0, -hz - offset * 0.65
    );

    const diameterEnd = new THREE.Vector3(
      hx, 0, -hz - offset * 0.65
    );

    addDimensionLine(
      diameterStart,
      diameterEnd,
      `Outer: ${diameter.toFixed(2)} mm`,
      maxDimension
    );
  }

  viewer.scene.add(dimensionGroup);
}

/* ==========================================
   AUTOMATIC STL DIMENSIONS
========================================== */

function updateDimensions() {
  if (!currentGeometry) return;

  const size = new THREE.Vector3();

  currentGeometry.boundingBox.getSize(size);

  const output = document.getElementById("stlDimensions");

  if (output) {
    let html = `
      <span class="dimension-chip dimension-x">
        الطول (X): ${size.x.toFixed(2)} mm
      </span>

      <span class="dimension-chip dimension-y">
        العرض (Y): ${size.y.toFixed(2)} mm
      </span>

      <span class="dimension-chip dimension-z">
        الارتفاع (Z): ${size.z.toFixed(2)} mm
      </span>
    `;

    const averageXY = (size.x + size.y) / 2;

    if (
      averageXY > 0 &&
      Math.abs(size.x - size.y) / averageXY <= 0.05
    ) {
      html += `
        <span class="dimension-chip dimension-x">
          القطر الخارجي التقريبي:
          ${Math.max(size.x, size.y).toFixed(2)} mm
        </span>
      `;
    }

    html += `
      <div style="
        width:100%;
        font-size:11px;
        color:#777;
        margin-top:6px;
      ">
        الأبعاد الكلية مستخرجة من ملف STL.
        القطر الخارجي قيمة تقريبية عند تطابق العرض والطول تقريباً.
      </div>
    `;

    output.innerHTML = html;
  }

  drawBoundingBox(size);
  drawModelDimensions(size);
}

/* ==========================================
   BOUNDING BOX
========================================== */

function drawBoundingBox(size) {
  if (!viewer) return;

  const boxGroup = viewer.scene.getObjectByName(
    "stlBoundingBox"
  );

  if (boxGroup) {
    viewer.scene.remove(boxGroup);
    disposeObjectGroup(boxGroup);
  }

  const group = new THREE.Group();
  group.name = "stlBoundingBox";

  const boxGeometry = new THREE.BoxGeometry(
    size.x, size.y, size.z
  );

  const edges = new THREE.EdgesGeometry(boxGeometry);

  const lines = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({
      color: 0x789b85,
      transparent: true,
      opacity: 0.65
    })
  );

  group.add(lines);
  viewer.scene.add(group);

  boxGeometry.dispose();
}

/* ==========================================
   RULER MEASUREMENT
========================================== */

function toggleMeasurement() {
  measureMode = !measureMode;
  measurePoints = [];

  const button = document.getElementById("stlMeasureBtn");

  if (button) {
    button.textContent = measureMode
      ? "إلغاء المسطرة"
      : "📏 المسطرة";

    button.classList.toggle("active", measureMode);
  }

  updateMeasureInfo(
    measureMode
      ? "اختر النقطة الأولى على سطح المجسم"
      : "تم إيقاف أداة القياس"
  );
}

function handleMeasurementClick(event) {
  if (!measureMode || !viewer || !currentModel) return;

  const rect = viewer.renderer.domElement.getBoundingClientRect();

  pointer.x =
    ((event.clientX - rect.left) / rect.width) * 2 - 1;

  pointer.y =
    -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, viewer.camera);

  const hits = raycaster.intersectObject(
    currentModel,
    false
  );

  if (!hits.length) return;

  const point = hits[0].point.clone();

  measurePoints.push(point);

  drawMeasurementPoint(point);

  if (measurePoints.length === 1) {
    updateMeasureInfo(
      "تم تحديد النقطة الأولى. اختر النقطة الثانية."
    );
  }

  if (measurePoints.length === 2) {
    calculateDistance();
    measurePoints = [];
  }
}

function getModelScale() {
  if (!currentGeometry) return 100;

  const size = new THREE.Vector3();

  currentGeometry.boundingBox.getSize(size);

  return Math.max(size.x, size.y, size.z, 1);
}

function drawMeasurementPoint(point) {
  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(
      Math.max(getModelScale() * 0.008, 0.25),
      16, 16
    ),
    new THREE.MeshBasicMaterial({
      color: 0xe53935
    })
  );

  marker.position.copy(point);

  viewer.scene.add(marker);
  measureObjects.push(marker);
}

function calculateDistance() {
  const [pointA, pointB] = measurePoints;

  const distance = pointA.distanceTo(pointB);

  const geometry = new THREE.BufferGeometry().setFromPoints([
    pointA, pointB
  ]);

  const line = new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({
      color: 0xe53935
    })
  );

  viewer.scene.add(line);
  measureObjects.push(line);

  updateMeasureInfo(
    `المسافة بين النقطتين: ${distance.toFixed(3)} mm`
  );
}

function updateMeasureInfo(message) {
  const output = document.getElementById("stlMeasureInfo");

  if (output) {
    output.textContent = message;
  }
}

/* ==========================================
   CLEAR MEASUREMENTS
========================================== */

function clearMeasurements() {
  if (viewer) {
    measureObjects.forEach(object => {
      viewer.scene.remove(object);

      if (object.geometry) {
        object.geometry.dispose();
      }

      if (object.material) {
        disposeMaterial(object.material);
      }
    });
  }

  measureObjects = [];
  measurePoints = [];

  updateMeasureInfo("لا توجد قياسات حالياً");
}

/* ==========================================
   RESET VIEW
========================================== */

function resetSTLView() {
  if (!viewer || !currentModel) return;

  clearMeasurements();

  measureMode = false;

  const button = document.getElementById("stlMeasureBtn");

  if (button) {
    button.textContent = "📏 المسطرة";
    button.classList.remove("active");
  }

  fitCameraToModel();
}

/* ==========================================
   XYZ AXES
========================================== */

function toggleAxes() {
  if (!axesHelper) return;

  axesHelper.visible = !axesHelper.visible;

  const button = document.getElementById("stlAxesBtn");

  if (button) {
    button.classList.toggle("active", axesHelper.visible);

    button.textContent = axesHelper.visible
      ? "إخفاء المحاور"
      : "إظهار المحاور";
  }
}

/* ==========================================
   FULLSCREEN
========================================== */

async function toggleFullscreen() {
  if (!viewer) return;

  const target =
    document.getElementById("stlViewerArea") ||
    viewer.container;

  try {
    if (!document.fullscreenElement) {
      if (target.requestFullscreen) {
        await target.requestFullscreen();
      } else if (target.webkitRequestFullscreen) {
        target.webkitRequestFullscreen();
      }
    } else if (document.exitFullscreen) {
      await document.exitFullscreen();
    } else if (document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    }
  } catch (error) {
    console.error("Fullscreen error:", error);
  }

  setTimeout(resizeViewer, 180);
}

/* ==========================================
   BUTTON CONNECTIONS
========================================== */

function connectViewerButtons() {
  document.getElementById("stlMeasureBtn")
    ?.addEventListener("click", toggleMeasurement);

  document.getElementById("stlClearBtn")
    ?.addEventListener("click", clearMeasurements);

  document.getElementById("stlResetBtn")
    ?.addEventListener("click", resetSTLView);

  document.getElementById("stlFullscreenBtn")
    ?.addEventListener("click", toggleFullscreen);

  document.getElementById("stlDimensionsBtn")
    ?.addEventListener("click", updateDimensions);

  document.getElementById("stlAxesBtn")
    ?.addEventListener("click", toggleAxes);
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    connectViewerButtons,
    { once: true }
  );
} else {
  connectViewerButtons();
}

/* ==========================================
   3D CARD PREVIEWS
========================================== */

const cardPreviewInstances = new Map();

function disposeCardPreview(card) {
  const instance = cardPreviewInstances.get(card);

  if (!instance) return;

  cancelAnimationFrame(instance.animationId);

  instance.controls.dispose();
  instance.renderer.dispose();

  instance.geometry.dispose();
  disposeMaterial(instance.material);

  instance.renderer.domElement.remove();

  cardPreviewInstances.delete(card);
}

function renderSTLPreviews() {
  const cards = document.querySelectorAll(
    "[data-stl-preview]"
  );

  cards.forEach(card => {
    if (cardPreviewInstances.has(card)) return;

    const url = card.dataset.url;

    if (!url) return;

    new STLLoader().load(
      url,

      geometry => {
        if (!card.isConnected || cardPreviewInstances.has(card)) {
          geometry.dispose();
          return;
        }

        const width = card.clientWidth;
        const height = card.clientHeight;

        if (!width || !height) {
          geometry.dispose();
          return;
        }

        const scene = new THREE.Scene();

        scene.background = new THREE.Color(0xeaf3ed);

        const camera = new THREE.PerspectiveCamera(
          38, width / height, 0.1, 100000
        );

        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: false
        });

        renderer.setPixelRatio(
          Math.min(window.devicePixelRatio || 1, 1.5)
        );

        renderer.setSize(width, height);

        renderer.domElement.className = "stl-card-canvas";

        card.appendChild(renderer.domElement);

        const controls = new OrbitControls(
          camera, renderer.domElement
        );

        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.enablePan = false;
        controls.enableZoom = false;
        controls.autoRotate = true;
        controls.autoRotateSpeed = 1.5;

        geometry.computeVertexNormals();
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();

        const material = new THREE.MeshStandardMaterial({
          color: 0x1769AA,
          metalness: 0.3,
          roughness: 0.4
        });

        const model = new THREE.Mesh(geometry, material);

        const center = new THREE.Vector3();

        geometry.boundingBox.getCenter(center);

        model.position.sub(center);

        scene.add(model);

        scene.add(
          new THREE.AmbientLight(0xffffff, 1.8)
        );

        const light = new THREE.DirectionalLight(
          0xffffff, 2.5
        );

        light.position.set(100, 150, 100);
        scene.add(light);

        const size = new THREE.Vector3();

        geometry.boundingBox.getSize(size);

        const maxSize = Math.max(
          size.x, size.y, size.z, 1
        );

        camera.position.set(
          maxSize * 1.8,
          maxSize * 1.5,
          maxSize * 2
        );

        controls.target.set(0, 0, 0);
        controls.update();

        card.querySelector(".preview-loading")?.remove();

        const instance = {
          renderer,
          controls,
          geometry,
          material,
          animationId: null,
          scene
        };

        cardPreviewInstances.set(card, instance);

        function animatePreview() {
          if (!card.isConnected) {
            disposeCardPreview(card);
            return;
          }

          instance.animationId = requestAnimationFrame(
            animatePreview
          );

          controls.update();
          renderer.render(scene, camera);
        }

        animatePreview();
      },

      undefined,

      error => {
        console.error("Card STL preview error:", error);

        const loading = card.querySelector(".preview-loading");

        if (loading) {
          loading.innerHTML = `
            <span>3D</span>
            <small>تعذرت معاينة المجسم</small>
          `;
        }
      }
    );
  });
}

/* ==========================================
   CLEANUP OLD CARD PREVIEWS
========================================== */

function cleanupCardPreviews() {
  cardPreviewInstances.forEach((instance, card) => {
    if (!card.isConnected) {
      disposeCardPreview(card);
    }
  });
}

/* ==========================================
   EXPORT FUNCTIONS
========================================== */

window.showSTL = showSTL;
window.resetSTLView = resetSTLView;
window.resizeViewer = resizeViewer;

window.toggleSTLMeasurement = toggleMeasurement;
window.clearSTLMeasurements = clearMeasurements;
window.toggleSTLFullscreen = toggleFullscreen;
window.toggleSTLAxes = toggleAxes;

window.renderSTLPreviews = renderSTLPreviews;
window.cleanupSTLPreviews = cleanupCardPreviews;

window.dispatchEvent(new Event("stl-viewer-ready"));
