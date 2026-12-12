
/* =========================================================
   VRS ROUTE GUIDER V2
   File: js/three-bus.js

   Loads one real GLB bus model into MapLibre.
========================================================= */

import * as THREE from
  "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js";

import { GLTFLoader } from
  "https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/GLTFLoader.js";

/* Bengaluru demonstration location */

const BUS_LOCATION = {
  longitude: 77.5946,
  latitude: 12.9716,
  altitude: 0
};

/* Your existing GitHub model */

const BUS_MODEL_URL = new URL(
  "../assets/city-bus.glb",
  import.meta.url
).href;

/* Add the 3D bus to the map */

export function add3DBus(map, options = {}) {

  const location = {
    longitude: options.longitude ?? BUS_LOCATION.longitude,
    latitude: options.latitude ?? BUS_LOCATION.latitude,
    altitude: options.altitude ?? BUS_LOCATION.altitude
  };

  const modelTransform = maplibregl.MercatorCoordinate.fromLngLat(
    {
      lng: location.longitude,
      lat: location.latitude
    },
    location.altitude
  );

  const customLayer = {
    id: "vrs-3d-bus",
    type: "custom",
    renderingMode: "3d",

    camera: null,
    scene: null,
    renderer: null,
    busModel: null,
    modelLoaded: false,

    onAdd(mapInstance, gl) {

      this.map = mapInstance;

      this.camera = new THREE.Camera();
      this.scene = new THREE.Scene();

      /* Lighting */

      const ambientLight = new THREE.AmbientLight(
        0xffffff,
        1.8
      );

      this.scene.add(ambientLight);

      const sunlight = new THREE.DirectionalLight(
        0xffffff,
        2.5
      );

      sunlight.position.set(100, -100, 200);

      this.scene.add(sunlight);

      const secondLight = new THREE.DirectionalLight(
        0xffffff,
        1.0
      );

      secondLight.position.set(-100, 100, 100);

      this.scene.add(secondLight);

      /* Three.js uses MapLibre's WebGL context */

      this.renderer = new THREE.WebGLRenderer({
        canvas: mapInstance.getCanvas(),
        context: gl,
        antialias: true
      });

      this.renderer.autoClear = false;

      /* Load GLB */

      const loader = new GLTFLoader();

      setBusStatus("Loading your 3D bus model...");

      loader.load(
        BUS_MODEL_URL,

        (gltf) => {

          const model = gltf.scene;

          /* Calculate original model dimensions */

          const box = new THREE.Box3().setFromObject(model);

          const size = new THREE.Vector3();

          const center = new THREE.Vector3();

          box.getSize(size);
          box.getCenter(center);

          const largestDimension = Math.max(
            size.x,
            size.y,
            size.z
          );

          if (!Number.isFinite(largestDimension) ||
              largestDimension <= 0) {
            setBusStatus("The 3D model has invalid dimensions.");
            return;
          }

          /*
            Normalize the model to approximately
            10 metres in its longest dimension.
          */

          const targetLength = 10;

          const normalizationScale =
            targetLength / largestDimension;

          model.scale.setScalar(normalizationScale);

          /*
            Move the model's centre to its origin
            and place its bottom on the ground.
          */

          model.position.set(
            -center.x * normalizationScale,
            -center.y * normalizationScale,
            -box.min.z * normalizationScale
          );

          model.traverse((object) => {

            if (object.isMesh) {
              object.castShadow = true;
              object.receiveShadow = true;

              if (object.material) {
                object.material.needsUpdate = true;
              }
            }

          });

          this.busModel = model;

          this.scene.add(model);

          this.modelLoaded = true;

          setBusStatus("3D bus loaded successfully.");

          console.log("VRS 3D bus loaded:", gltf);

          this.map.triggerRepaint();
        },

        (progress) => {

          if (progress.total > 0) {
            const percentage = Math.round(
              (progress.loaded / progress.total) * 100
            );

            setBusStatus(
              `Loading 3D bus model: ${percentage}%`
            );
          }

        },

        (error) => {

          console.error(
            "VRS GLB loading error:",
            error
          );

          setBusStatus(
            "3D bus could not load. Check the GLB file URL and browser console."
          );

        }
      );

    },

    render(gl, args) {

      if (!this.renderer || !this.camera) {
        return;
      }

      /*
        Convert the geographical position into
        MapLibre's Mercator coordinate system.
      */

      const rotationX = new THREE.Matrix4()
        .makeRotationAxis(
          new THREE.Vector3(1, 0, 0),
          Math.PI / 2
        );

      const rotationY = new THREE.Matrix4()
        .makeRotationAxis(
          new THREE.Vector3(0, 1, 0),
          0
        );

      const rotationZ = new THREE.Matrix4()
        .makeRotationAxis(
          new THREE.Vector3(0, 0, 1),
          0
        );

      const mapMatrix = new THREE.Matrix4()
        .fromArray(
          args.defaultProjectionData.mainMatrix
        );

      const modelMatrix = new THREE.Matrix4()
        .makeTranslation(
          modelTransform.x,
          modelTransform.y,
          modelTransform.z
        )
        .scale(
          new THREE.Vector3(
            modelTransform.meterInMercatorCoordinateUnits(),
            -modelTransform.meterInMercatorCoordinateUnits(),
            modelTransform.meterInMercatorCoordinateUnits()
          )
        )
        .multiply(rotationX)
        .multiply(rotationY)
        .multiply(rotationZ);

      this.camera.projectionMatrix = mapMatrix.multiply(
        modelMatrix
      );

      this.renderer.resetState();

      this.renderer.render(
        this.scene,
        this.camera
      );
    },

    onRemove() {

      if (this.busModel) {
        this.scene.remove(this.busModel);
      }

      if (this.renderer) {
        this.renderer.dispose();
      }

    }
  };

  if (map.getLayer("vrs-3d-bus")) {
    map.removeLayer("vrs-3d-bus");
  }

  map.addLayer(customLayer);

  return customLayer;
}

/* Update the map status */

function setBusStatus(message) {

  const status = document.getElementById("mapStatus");

  if (status) {
    status.textContent = message;
  }

  console.log("VRS bus:", message);
}
