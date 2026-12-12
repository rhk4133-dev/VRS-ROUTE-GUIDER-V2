
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const BUS_MODEL_URL = new URL("../assets/city-bus.glb", import.meta.url);

const TEST_LOCATION = {
  longitude: 77.5946,
  latitude: 12.9716
};

const BUS_LENGTH_METERS = 10.5;

let mapInstance;
let scene;
let camera;
let renderer;
let busGroup;
let busOrigin;
let busLoaded = false;

function setStatus(message) {
  const element = document.getElementById("mapStatus");
  if (element) element.textContent = message;
}

function loadBusModel() {
  const loader = new GLTFLoader();

  fetch(BUS_MODEL_URL)
    .then((response) => {
      if (!response.ok) {
        throw new Error(
          "Model request failed: HTTP " + response.status
        );
      }

      return response.arrayBuffer();
    })
    .then((buffer) => {
      if (buffer.byteLength < 20) {
        throw new Error("The downloaded model file is too small.");
      }

      const view = new DataView(buffer);

      const magic = view.getUint32(0, true);
      const version = view.getUint32(4, true);
      const declaredLength = view.getUint32(8, true);

      // GLB magic must be the ASCII value for glTF.
      if (
        magic !== 0x46546c67 ||
        version !== 2 ||
        declaredLength !== buffer.byteLength
      ) {
        throw new Error(
          "Invalid GLB file. Check the uploaded city-bus.glb."
        );
      }

      console.log(
        "GLB file verified:",
        buffer.byteLength,
        "bytes"
      );

      loader.parse(
        buffer,
        "",
        (gltf) => {
          addModelToScene(gltf);
        },
        (error) => {
          console.error("GLB parser error:", error);
          setStatus("3D model parsing failed. Check Console.");
        }
      );
    })
    .catch((error) => {
      console.error("Bus model download error:", error);
      setStatus(error.message);
    });
}

function addModelToScene(gltf) {
  const model = gltf.scene;

  model.updateMatrixWorld(true);

  const bounds = new THREE.Box3().setFromObject(model);
  const dimensions = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());

  const longestDimension = Math.max(
    dimensions.x,
    dimensions.y,
    dimensions.z
  );

  if (!Number.isFinite(longestDimension) || longestDimension <= 0) {
    setStatus("The 3D bus model has invalid dimensions.");
    return;
  }

  const scale = BUS_LENGTH_METERS / longestDimension;

  model.scale.setScalar(scale);

  model.position.set(
    -center.x * scale,
    -center.y * scale,
    -center.z * scale
  );

  // Convert the model's usual Y-up orientation
  // into the map's Z-up orientation.
  model.rotation.x = Math.PI / 2;

  model.traverse((object) => {
    if (object.isMesh) {
      object.frustumCulled = false;
    }
  });

  busGroup.add(model);

  busLoaded = true;

  console.log("VRS 3D bus loaded successfully.");
  console.log("Model dimensions:", dimensions);

  setStatus("3D BMTC test bus loaded");

  mapInstance.triggerRepaint();
}

export function add3DBus(map) {
  mapInstance = map;

  scene = new THREE.Scene();
  camera = new THREE.Camera();

  scene.add(new THREE.AmbientLight(0xffffff, 2));

  const sunlight = new THREE.DirectionalLight(0xffffff, 2);
  sunlight.position.set(0, -70, 100);
  scene.add(sunlight);

  busGroup = new THREE.Group();
  busGroup.matrixAutoUpdate = false;
  scene.add(busGroup);

  const customLayer = {
    id: "vrs-3d-bus",
    type: "custom",
    renderingMode: "3d",

    onAdd(map, gl) {
      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl
      });

      renderer.autoClear = false;

      updateBusPosition(
        TEST_LOCATION.longitude,
        TEST_LOCATION.latitude
      );

      loadBusModel();
    },

    render(gl, args) {
      if (!renderer || !busLoaded) return;

      const mainMatrix =
        args.defaultProjectionData.mainMatrix;

      camera.projectionMatrix.fromArray(mainMatrix);

      camera.projectionMatrixInverse
        .copy(camera.projectionMatrix)
        .invert();

      renderer.resetState();
      renderer.render(scene, camera);
    }
  };

  map.addLayer(customLayer);
}

export function updateBusPosition(longitude, latitude) {
  if (!mapInstance || !busGroup) return;

  busOrigin = maplibregl.MercatorCoordinate.fromLngLat(
    [longitude, latitude],
    0
  );

  const meterScale =
    busOrigin.meterInMercatorCoordinateUnits();

  const modelMatrix = new THREE.Matrix4()
    .makeTranslation(
      busOrigin.x,
      busOrigin.y,
      busOrigin.z
    )
    .scale(
      new THREE.Vector3(
        meterScale,
        -meterScale,
        meterScale
      )
    )
    .multiply(
      new THREE.Matrix4().makeRotationX(Math.PI / 2)
    );

  busGroup.matrix.copy(modelMatrix);

  mapInstance.triggerRepaint();
}
