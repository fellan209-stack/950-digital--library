
import * as THREE from "https://esm.sh/three@0.160.0";
import { OrbitControls } from "https://esm.sh/three@0.160.0/examples/jsm/controls/OrbitControls.js";
import { STLLoader } from "https://esm.sh/three@0.160.0/examples/jsm/loaders/STLLoader.js";

let scene, camera, renderer, controls;
let currentModel = null;
let animationId = null;

function initializeViewer(container) {
  if (!container) return;

  if (renderer) {
    cancelAnimationFrame(animationId);
    renderer.dispose();
    renderer.domElement.remove();
  }

  scene = new THREE.Scene();
  scene.background = new THREE.Color("#f0f5f2");

  camera = new THREE.PerspectiveCamera(
    45,
    container.clientWidth / container.clientHeight,
    0.1,
    10000
  );

  camera.position.set(100, 100, 150);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);

  container.innerHTML = "";
  container.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;

  const ambientLight = new THREE.AmbientLight(0xffffff, 1.5);
  scene.add(ambientLight);

  const light = new THREE.DirectionalLight(0xffffff, 2);
  light.position.set(100, 150, 100);
  scene.add(light);

  const grid = new THREE.GridHelper(200, 20, 0x16794b, 0xcbd8cf);
  scene.add(grid);

  function animate() {
    animationId = requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }

  animate();

  window.addEventListener("resize", resizeViewer);
}

function resizeViewer() {
  const container = renderer?.domElement?.parentElement;
  if (!container || !renderer) return;

  const width = container.clientWidth;
  const height = container.clientHeight;

  if (!width || !height) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

window.showSTL = function(fileUrl, containerId = "stlCanvas") {
  const container = document.getElementById(containerId);
  if (!container) return;

  initializeViewer(container);

  const loader = new STLLoader();

  loader.load(
    fileUrl,
    function(geometry) {
      if (currentModel) {
        scene.remove(currentModel);
        currentModel.geometry.dispose();
      }

      geometry.computeVertexNormals();
      geometry.computeBoundingBox();

      const material = new THREE.MeshStandardMaterial({
        color: 0x168052,
        metalness: 0.25,
        roughness: 0.45
      });

      currentModel = new THREE.Mesh(geometry, material);

      const center = new THREE.Vector3();
      geometry.boundingBox.getCenter(center);

      currentModel.position.sub(center);
      scene.add(currentModel);

      const size = new THREE.Vector3();
      geometry.boundingBox.getSize(size);

      const maxDimension = Math.max(size.x, size.y, size.z);
      const distance = maxDimension * 2.5;

      camera.position.set(distance, distance, distance);
      controls.target.set(0, 0, 0);
      controls.update();
    },
    undefined,
    function(error) {
      console.error("STL loading error:", error);
      container.innerHTML =
        "<p style='padding:20px;text-align:center'>تعذر تحميل نموذج STL</p>";
    }
  );
};

window.resetSTLView = function() {
  if (!camera || !controls) return;

  camera.position.set(100, 100, 150);
  controls.target.set(0, 0, 0);
  controls.update();
};
