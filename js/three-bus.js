
/* VRS ROUTE GUIDER - 3D BMTC BUS
   Displays the actual city-bus.glb model on the map.
*/

import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js";

const BUS_MODEL_URL = "./assets/city-bus.glb";

// Bengaluru test position
const TEST_BUS = {
  longitude: 77.5946,
  latitude: 12.9716
};

let map;
let busModel;
let scene;
let camera;
let renderer;
let customLayer;

export function add3DBus(mapInstance) {
  map = mapInstance;

  customLayer = {
    id: "vrs-3d-bus",
    type: "custom",
    renderingMode: "3d",

    onAdd: function (map, gl) {
      camera = new THREE.Camera();
      scene = new THREE.Scene();

      const ambient = new THREE.AmbientLight(0xffffff, 2);
      scene.add(ambient);

      const sunlight = new THREE.DirectionalLight(0xffffff, 2);
      sunlight.position.set(0, -70, 100);
      scene.add(sunlight);

      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl
      });

      renderer.autoClear = false;

      const loader = new GLTFLoader();

      loader.load(
        BUS_MODEL_URL,
        (gltf) => {
          busModel = gltf.scene;

          // Adjust model size and orientation if needed.
          busModel.scale.set(1, 1, 1);
          busModel.rotation.x = Math.PI / 2;

          scene.add(busModel);
          updateBusPosition(TEST_BUS.longitude, TEST_BUS.latitude);
          map.triggerRepaint();

          console.log("VRS 3D bus model loaded.");
        },
        undefined,
        (error) => {
          console.error("Could not load city-bus.glb:", error);
        }
      );
    },

    render: function (gl, matrix) {
      if (!busModel) return;

      camera.projectionMatrix = new THREE.Matrix4().fromArray(matrix);
      renderer.resetState();
      renderer.render(scene, camera);

      map.triggerRepaint();
    }
  };

  map.addLayer(customLayer);
}

export function updateBusPosition(longitude, latitude) {
  if (!map || !busModel) return;

  const mercator = maplibregl.MercatorCoordinate.fromLngLat(
    [longitude, latitude],
    0
  );

  const scale = mercator.meterInMercatorCoordinateUnits();

  const rotation = new THREE.Matrix4().makeRotationZ(0);

  const modelMatrix = new THREE.Matrix4()
    .makeTranslation(mercator.x, mercator.y, mercator.z)
    .scale(new THREE.Vector3(scale, -scale, scale))
    .multiply(rotation);

  busModel.matrixAutoUpdate = false;
  busModel.matrix.copy(modelMatrix);
}
