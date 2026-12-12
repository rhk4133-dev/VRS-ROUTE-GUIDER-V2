
/* =========================================================
   VRS ROUTE GUIDER V2
   File: js/three-bus.js

   Loads the existing city-bus.glb model into MapLibre.
   This is a stationary visual test model, not a live bus.
========================================================= */

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const BUS_MODEL_URL = new URL("../assets/city-bus.glb", import.meta.url);

const BUS_LOCATION = {
  longitude: 77.5946,
  latitude: 12.9716
};

const BUS_LENGTH_METERS = 12;

export function addThreeDBusLayer(map) {
  if (!map) {
    console.error("VRS: Map was not provided.");
    return;
  }

  if (map.getLayer("vrs-3d-bus")) {
    console.log("VRS: 3D bus layer already exists.");
    return;
  }

  const status = document.getElementById("mapStatus");

  function showStatus(message) {
    if (status) status.textContent = message;
  }

  const origin = maplibreMercatorLocation();

  function maplibreMercatorLocation() {
    return maplibregl.MercatorCoordinate.fromLngLat(
      [BUS_LOCATION.longitude, BUS_LOCATION.latitude],
      0
    );
  }

  const modelLayer = {
    id: "vrs-3d-bus",
    type: "custom",
    renderingMode: "3d",

    renderer: null,
    camera: null,
    scene: null,
    busModel: null,

    onAdd(mapInstance, gl) {
      try {
        this.scene = new THREE.Scene();

        this.camera = new THREE.Camera();

        this.renderer = new THREE.WebGLRenderer({
          canvas: mapInstance.getCanvas(),
          context: gl,
          antialias: true
        });

        this.renderer.autoClear = false;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;

        this.scene.add(
          new THREE.HemisphereLight(
            0xffffff,
            0x46546b,
            2.2
          )
        );

        const sunlight = new THREE.DirectionalLight(
          0xffffff,
          2.5
        );

        sunlight.position.set(-30, -50, 100);
        this.scene.add(sunlight);

        const loader = new GLTFLoader();

        showStatus("Loading your 3D bus model...");

        loader.load(
          BUS_MODEL_URL.href,

          (gltf) => {
            try {
              const model = gltf.scene;

              const bounds = new THREE.Box3().setFromObject(model);
              const size = bounds.getSize(new THREE.Vector3());
              const center = bounds.getCenter(new THREE.Vector3());

              const largestDimension = Math.max(
                size.x,
                size.y,
                size.z
              );

              if (!Number.isFinite(largestDimension) ||
                  largestDimension <= 0) {
                throw new Error("The bus model has invalid dimensions.");
              }

              // Normalize the model to approximately bus size.
              const scaleFactor = BUS_LENGTH_METERS / largestDimension;

              model.scale.setScalar(scaleFactor);

              // Center the model and place its bottom at ground level.
              model.position.set(
                -center.x * scaleFactor,
                -bounds.min.y * scaleFactor,
                -center.z * scaleFactor
              );

              model.traverse((object) => {
                if (object.isMesh) {
                  object.castShadow = true;
                  object.receiveShadow = true;

                  if (object.material) {
                    object.material.side = THREE.DoubleSide;
                  }
                }
              });

              this.busModel = model;
              this.scene.add(model);

              showStatus("3D bus model loaded successfully.");

              console.log("VRS: 3D bus model loaded.", {
                modelURL: BUS_MODEL_URL.href,
                dimensions: size
              });

              mapInstance.triggerRepaint();

            } catch (error) {
              console.error("VRS model setup error:", error);
              showStatus("3D bus model could not be prepared. Check the console.");
            }
          },

          undefined,

          (error) => {
            console.error("VRS GLB loading error:", error);

            showStatus(
              "Could not load city-bus.glb. Check the model URL and browser console."
            );
          }
        );

      } catch (error) {
        console.error("VRS 3D layer setup error:", error);
        showStatus("Could not initialize the 3D bus renderer.");
      }
    },

    render(gl, args) {
      if (!this.renderer || !this.busModel) return;

      const mercator = maplibregl.MercatorCoordinate.fromLngLat(
        [BUS_LOCATION.longitude, BUS_LOCATION.latitude],
        0
      );

      const meterScale = mercator.meterInMercatorCoordinateUnits();

      const mapMatrix = new THREE.Matrix4().fromArray(
        args.defaultProjectionData.mainMatrix
      );

      const modelTransform = new THREE.Matrix4()
        .makeTranslation(
          mercator.x,
          mercator.y,
          mercator.z
        )
        .scale(
          new THREE.Vector3(
            meterScale,
            meterScale,
            meterScale
          )
        )
        .multiply(
          new THREE.Matrix4().makeRotationX(Math.PI / 2)
        );

      this.camera.projectionMatrix
        .copy(mapMatrix)
        .multiply(modelTransform);

      this.camera.projectionMatrixInverse
        .copy(this.camera.projectionMatrix)
        .invert();

      this.renderer.resetState();
      this.renderer.render(this.scene, this.camera);

      map.triggerRepaint();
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

  map.on("style.load", () => {
    if (!map.getLayer("vrs-3d-bus")) {
      map.addLayer(modelLayer);
    }
  });
}
