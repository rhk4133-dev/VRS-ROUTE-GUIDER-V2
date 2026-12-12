
import * as THREE from "three";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js";

const BUS_MODEL_URL = "./assets/city-bus.glb";

const BUS_LOCATION = {
  longitude: 77.5946,
  latitude: 12.9716
};

const BUS_LENGTH_METERS = 10.5;

let mapInstance;
let busGroup;
let busModel;
let renderer;
let camera;
let scene;
let busOrigin;

export function add3DBus(map) {
  mapInstance = map;

  scene = new THREE.Scene();
  camera = new THREE.Camera();

  scene.add(new THREE.AmbientLight(0xffffff, 2));

  const sunlight = new THREE.DirectionalLight(0xffffff, 2);
  sunlight.position.set(0, -50, 100);
  scene.add(sunlight);

  const customLayer = {
    id: "vrs-3d-bus",
    type: "custom",
    renderingMode: "3d",

    onAdd(map, gl) {
      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true
      });

      renderer.autoClear = false;

      busOrigin = maplibregl.MercatorCoordinate.fromLngLat([
        BUS_LOCATION.longitude,
        BUS_LOCATION.latitude
      ]);

      busGroup = new THREE.Group();
      busGroup.matrixAutoUpdate = false;
      scene.add(busGroup);

      const loader = new GLTFLoader();

      loader.load(
        BUS_MODEL_URL,

        (gltf) => {
          busModel = gltf.scene;

          // Measure the uploaded model.
          busModel.updateMatrixWorld(true);

          const bounds = new THREE.Box3().setFromObject(busModel);
          const dimensions = bounds.getSize(new THREE.Vector3());
          const center = bounds.getCenter(new THREE.Vector3());

          const longestDimension = Math.max(
            dimensions.x,
            dimensions.y,
            dimensions.z
          );

          if (!longestDimension) {
            console.error("The bus model has invalid dimensions.");
            return;
          }

          // Scale the model to approximately bus length.
          const modelScale = BUS_LENGTH_METERS / longestDimension;
          busModel.scale.setScalar(modelScale);

          // Center the model around its origin.
          busModel.position.set(
            -center.x * modelScale,
            -center.y * modelScale,
            -center.z * modelScale
          );

          // GLTF models commonly use Y as their up direction.
          busModel.rotation.x = Math.PI / 2;

          busModel.traverse((object) => {
            if (object.isMesh) {
              object.frustumCulled = false;
              object.castShadow = true;
              object.receiveShadow = true;
            }
          });

          busGroup.add(busModel);

          console.log("VRS 3D bus model loaded:", dimensions);

          map.triggerRepaint();
          document.getElementById("mapStatus").textContent =
            "3D BMTC test bus loaded";
        },

        (progress) => {
          if (progress.total > 0) {
            const percent = Math.round(
              (progress.loaded / progress.total) * 100
            );

            document.getElementById("mapStatus").textContent =
              "Loading 3D bus: " + percent + "%";
          }
        },

        (error) => {
          console.error("Bus model loading failed:", error);

          document.getElementById("mapStatus").textContent =
            "Could not load city-bus.glb. Check assets folder.";
        }
      );
    },

    render(gl, args) {
      if (!busGroup || !renderer || !busOrigin) return;

      const mercatorScale =
        busOrigin.meterInMercatorCoordinateUnits();

      const rotation = new THREE.Matrix4()
        .makeRotationX(Math.PI / 2);

      const modelMatrix = new THREE.Matrix4()
        .makeTranslation(
          busOrigin.x,
          busOrigin.y,
          busOrigin.z
        )
        .scale(
          new THREE.Vector3(
            mercatorScale,
            -mercatorScale,
            mercatorScale
          )
        )
        .multiply(rotation);

      const mapMatrix = new THREE.Matrix4().fromArray(
        args.defaultProjectionData.mainMatrix
      );

      camera.projectionMatrix.copy(mapMatrix.multiply(modelMatrix));
      camera.projectionMatrixInverse
        .copy(camera.projectionMatrix)
        .invert();

      renderer.resetState();
      renderer.render(scene, camera);
    }
  };

  mapInstance.addLayer(customLayer);
}

export function updateBusPosition(longitude, latitude) {
  if (!mapInstance || !busGroup) return;

  busOrigin = maplibregl.MercatorCoordinate.fromLngLat([
    longitude,
    latitude
  ]);

  mapInstance.triggerRepaint();
}
