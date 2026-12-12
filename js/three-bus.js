
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

// Resolve the model relative to route.html, not the JS folder.
const BUS_MODEL_URL = new URL(
  "./assets/city-bus.glb",
  window.location.href
);

const TEST_LOCATION = {
  longitude: 77.5946,
  latitude: 12.9716
};

let mapInstance;
let scene;
let camera;
let renderer;
let busGroup;
let busLoaded = false;

function setStatus(message) {
  const element = document.getElementById("mapStatus");
  if (element) element.textContent = message;
}

async function loadBusModel() {
  setStatus("Downloading 3D bus model...");

  try {
    console.log("Bus model URL:", BUS_MODEL_URL.href);

    const response = await fetch(
      BUS_MODEL_URL.href + "?v=3",
      { cache: "no-store" }
    );

    if (!response.ok) {
      throw new Error(
        "HTTP " + response.status +
        " while downloading " + BUS_MODEL_URL.href
      );
    }

    const buffer = await response.arrayBuffer();

    console.log("Downloaded model bytes:", buffer.byteLength);

    // Expected uploaded file size is approximately 5.38 MB.
    if (buffer.byteLength < 1000000) {
      throw new Error(
        "Wrong model response: " +
        buffer.byteLength +
        " bytes. Expected approximately 5.38 MB. URL: " +
        BUS_MODEL_URL.href
      );
    }

    const view = new DataView(buffer);

    const magic = view.getUint32(0, true);
    const version = view.getUint32(4, true);
    const declaredLength = view.getUint32(8, true);

    if (
      magic !== 0x46546c67 ||
      version !== 2 ||
      declaredLength !== buffer.byteLength
    ) {
      throw new Error(
        "The downloaded response is not a valid GLB 2.0 file."
      );
    }

    setStatus("Parsing 3D bus model...");

    const loader = new GLTFLoader();

    loader.parse(
      buffer,
      new URL("./assets/", window.location.href).href,

      (gltf) => {
        try {
          addModel(gltf);
        } catch (error) {
          console.error("Model setup error:", error);
          setStatus("Bus model setup failed. Check Console.");
        }
      },

      (error) => {
        console.error("GLB parsing error:", error);
        setStatus("GLB parsing failed. Check browser Console.");
      }
    );

  } catch (error) {
    console.error("3D bus loading error:", error);
    setStatus(error.message);
  }
}

function addModel(gltf) {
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
    throw new Error("The bus model has invalid dimensions.");
  }

  const scale = 10.5 / longestDimension;

  model.scale.setScalar(scale);

  model.position.set(
    -center.x * scale,
    -center.y * scale,
    -center.z * scale
  );

  // Convert the GLTF model's up direction for the map.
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

      const matrix =
        args.defaultProjectionData?.mainMatrix;

      if (!matrix) {
        console.error("MapLibre projection matrix unavailable.");
        return;
      }

      camera.projectionMatrix.fromArray(matrix);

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

  const position =
    maplibregl.MercatorCoordinate.fromLngLat(
      [longitude, latitude],
      0
    );

  const meterScale =
    position.meterInMercatorCoordinateUnits();

  const modelMatrix = new THREE.Matrix4()
    .makeTranslation(
      position.x,
      position.y,
      position.z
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
