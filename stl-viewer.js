
import * as THREE from "https://esm.sh/three@0.160.0";
import { STLLoader } from "https://esm.sh/three@0.160.0/examples/jsm/loaders/STLLoader.js";
import { OrbitControls } from "https://esm.sh/three@0.160.0/examples/jsm/controls/OrbitControls.js";

/* ==========================================
   950 ENGINEERING LIBRARY
   FULL STL VIEWER + 3D CARD PREVIEWS
========================================== */

const loader = new STLLoader();

let viewer = null;
let currentModel = null;
let currentGeometry = null;
let measureMode = false;
let measurePoints = [];
let measureObjects = [];
let dimensionGroup = null;
let raycaster = new THREE.Raycaster();
let pointer = new THREE.Vector2();

/* ==========================================
   FULL VIEWER INITIALIZATION
========================================== */

function initializeViewer(containerId) {
  const container = document.getElementById(containerId);

  if (!container) {
    console.error("STL container not found:", containerId);
    return null;
  }

  if (viewer) {
    disposeViewer();
  }

  container.innerHTML = "";

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf0f5f2);

  const width = container.clientWidth || 800;
  const height = container.clientHeight || 400;

  const camera = new THREE.PerspectiveCamera(
    45,
    width / height,
    0.1,
    100000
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
    camera,
    renderer.domElement
  );

  controls.enableDamping = true;
  controls.dampingFactor = 0.07;

  scene.add(new THREE.AmbientLight(0xffffff, 1.5));

  const light1 = new THREE.DirectionalLight(0xffffff, 2.5);
  light1.position.set(100, 150, 100);
  scene.add(light1);

  const light2 = new THREE.DirectionalLight(0xffffff, 1.1);
  light2.position.set(-100, -50, -100);
  scene.add(light2);

  const grid = new THREE.GridHelper(
    200,
    20,
    0x9bb7a5,
    0xd5e2d9
  );

  scene.add(grid);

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

  const animate = () => {
    if (!viewer || viewer.renderer !== renderer) return;

    viewer.animationId = requestAnimationFrame(animate);

    controls.update();
    renderer.render(scene, camera);
  };

  animate();

  viewer.resizeObserver = new ResizeObserver(() => {
    resizeViewer();
  });

  viewer.resizeObserver.observe(container);

  renderer.domElement.addEventListener(
    "click",
    handleMeasurementClick
  );

  return viewer;
}

/* ==========================================
   DISPOSE VIEWER
========================================== */

function disposeViewer() {
  if (!viewer) return;

  cancelAnimationFrame(viewer.animationId);

  if (viewer.resizeObserver) {
    viewer.resizeObserver.disconnect();
  }

  viewer.controls.dispose();

  if (currentModel) {
    viewer.scene.remove(currentModel);

    currentModel.geometry.dispose();
    currentModel.material.dispose();

    currentModel = null;
    currentGeometry = null;
  }

  clearMeasurements();

  if (dimensionGroup) {
    viewer.scene.remove(dimensionGroup);
    dimensionGroup = null;
  }

  viewer.renderer.dispose();

  if (viewer.renderer.domElement.parentElement) {
    viewer.renderer.domElement.remove();
  }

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

/* ==========================================
   LOAD STL FILE
========================================== */

function showSTL(url, containerId = "stlCanvas") {
  const instance = initializeViewer(containerId);

  if (!instance) return;

  loader.load(
    url,

    (geometry) => {
      if (!viewer || viewer !== instance) {
        geometry.dispose();
        return;
      }

      currentGeometry = geometry;

      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();

      const material = new THREE.MeshStandardMaterial({
        color: 0x168052,
        metalness: 0.25,
        roughness: 0.45
      });

      const mesh = new THREE.Mesh(geometry, material);

      const center = new THREE.Vector3();

      geometry.boundingBox.getCenter(center);
      mesh.position.sub(center);

      currentModel = mesh;
      viewer.scene.add(mesh);

      fitCameraToModel();
      updateDimensions();
    },

    undefined,

    (error) => {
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
            Failed to load STL file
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

  const box = currentGeometry.boundingBox;

  const size = new THREE.Vector3();
  box.getSize(size);

  const maxDimension = Math.max(
    size.x,
    size.y,
    size.z,
    1
  );

  const distance = maxDimension * 2.5;

  viewer.camera.position.set(
    distance,
    distance * 0.8,
    distance
  );

  viewer.controls.target.set(0, 0, 0);

  viewer.camera.near = Math.max(maxDimension / 1000, 0.01);
  viewer.camera.far = maxDimension * 100;
  viewer.camera.updateProjectionMatrix();

  viewer.controls.update();

  if (viewer.grid) {
    viewer.grid.scale.setScalar(
      Math.max(maxDimension / 200, 0.01)
    );
  }
}

/* ==========================================
   XYZ DIMENSIONS
   STL units assumed to be millimeters
========================================== */

function updateDimensions() {
  if (!currentGeometry) return;

  const box = currentGeometry.boundingBox;

  const size = new THREE.Vector3();
  box.getSize(size);

  const dimensions = {
    x: size.x,
    y: size.y,
    z: size.z
  };

  const output = document.getElementById("stlDimensions");

  if (output) {
    output.innerHTML = `
      <div style="
        display:flex;
        flex-wrap:wrap;
        gap:12px;
        margin:12px 0;
        font-size:13px;
      ">
        <span style="color:#d9534f">
          X: ${dimensions.x.toFixed(2)} mm
        </span>

        <span style="color:#198754">
          Y: ${dimensions.y.toFixed(2)} mm
        </span>

        <span style="color:#0d6efd">
          Z: ${dimensions.z.toFixed(2)} mm
        </span>
      </div>
    `;
  }

  drawBoundingBox(size);
}

/* ==========================================
   BOUNDING BOX
========================================== */

function drawBoundingBox(size) {
  if (!viewer) return;

  if (dimensionGroup) {
    viewer.scene.remove(dimensionGroup);
    dimensionGroup = null;
  }

  dimensionGroup = new THREE.Group();

  const boxGeometry = new THREE.BoxGeometry(
    size.x,
    size.y,
    size.z
  );

  const edges = new THREE.EdgesGeometry(boxGeometry);

  const lines = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({
      color: 0x789b85,
      transparent: true,
      opacity: 0.6
    })
  );

  dimensionGroup.add(lines);
  viewer.scene.add(dimensionGroup);

  boxGeometry.dispose();
  edges.dispose();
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
      : "أداة المسطرة";
  }

  updateMeasureInfo(
    measureMode
      ? "اختر النقطة الأولى على المجسم"
      : "تم إيقاف أداة القياس"
  );
}

function handleMeasurementClick(event) {
  if (!measureMode || !viewer || !currentModel) return;

  const rect = viewer.renderer.domElement.getBoundingClientRect();

  pointer.x = (
    (event.clientX - rect.left) / rect.width
  ) * 2 - 1;

  pointer.y = -(
    (event.clientY - rect.top) / rect.height
  ) * 2 + 1;

  raycaster.setFromCamera(pointer, viewer.camera);

  const intersections = raycaster.intersectObject(
    currentModel,
    false
  );

  if (!intersections.length) return;

  const point = intersections[0].point.clone();

  measurePoints.push(point);

  drawMeasurementPoint(point);

  if (measurePoints.length === 1) {
    updateMeasureInfo("اختر النقطة الثانية");
  }

  if (measurePoints.length === 2) {
    calculateDistance();
    measurePoints = [];
  }
}

function drawMeasurementPoint(point) {
  const geometry = new THREE.SphereGeometry(0.8, 16, 16);

  const material = new THREE.MeshBasicMaterial({
    color: 0xe53935
  });

  const marker = new THREE.Mesh(geometry, material);

  marker.position.copy(point);

  viewer.scene.add(marker);
  measureObjects.push(marker);
}

function calculateDistance() {
  const pointA = measurePoints[0];
  const pointB = measurePoints[1];

  const distance = pointA.distanceTo(pointB);

  const lineGeometry = new THREE.BufferGeometry().setFromPoints([
    pointA,
    pointB
  ]);

  const line = new THREE.Line(
    lineGeometry,
    new THREE.LineBasicMaterial({
      color: 0xe53935,
      linewidth: 2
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
  if (!viewer) {
    measureObjects = [];
    measurePoints = [];
    return;
  }

  measureObjects.forEach((object) => {
    viewer.scene.remove(object);

    if (object.geometry) object.geometry.dispose();

    if (object.material) object.material.dispose();
  });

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
    button.textContent = "أداة المسطرة";
  }

  fitCameraToModel();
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
      await target.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch (error) {
    console.error("Fullscreen error:", error);
  }

  setTimeout(resizeViewer, 150);
}

document.addEventListener("fullscreenchange", resizeViewer);

/* ==========================================
   BUTTON CONNECTIONS
========================================== */

document.addEventListener("DOMContentLoaded", () => {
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
});

/* ==========================================
   3D PREVIEWS INSIDE LIBRARY CARDS
========================================== */

const cardPreviewInstances = new Map();

function disposeCardPreview(card) {
  const instance = cardPreviewInstances.get(card);

  if (!instance) return;

  cancelAnimationFrame(instance.animationId);

  instance.controls.dispose();

  instance.renderer.dispose();

  instance.geometry.dispose();

  instance.material.dispose();

  instance.renderer.domElement.remove();

  cardPreviewInstances.delete(card);
}

function renderSTLPreviews() {
  const cards = document.querySelectorAll("[data-stl-preview]");

  cards.forEach((card) => {
    if (cardPreviewInstances.has(card)) return;

    const url = card.dataset.url;

    if (!url) return;

    const cardLoader = new STLLoader();

    cardLoader.load(
      url,

      (geometry) => {
        if (!card.isConnected) {
          geometry.dispose();
          return;
        }

        if (cardPreviewInstances.has(card)) {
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
          38,
          width / height,
          0.1,
          100000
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
          camera,
          renderer.domElement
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
          color: 0x168052,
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
          0xffffff,
          2.5
        );

        light.position.set(100, 150, 100);

        scene.add(light);

        const size = new THREE.Vector3();

        geometry.boundingBox.getSize(size);

        const maxSize = Math.max(
          size.x,
          size.y,
          size.z,
          1
        );

        camera.position.set(
          maxSize * 1.8,
          maxSize * 1.5,
          maxSize * 2
        );

        controls.target.set(0, 0, 0);
        controls.update();

        const loading = card.querySelector(".preview-loading");

        if (loading) loading.remove();

        const instance = {
          renderer,
          controls,
          geometry,
          material,
          animationId: null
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

      (error) => {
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

window.renderSTLPreviews = renderSTLPreviews;
window.cleanupSTLPreviews = cleanupCardPreviews;

window.dispatchEvent(new Event("stl-viewer-ready"));
