using System.IO;
using MedSim.Runtime;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace MedSim.EditorTools
{
    /// <summary>
    /// Creates the one scene the app needs: a camera, a key light and the
    /// bootstrap object that builds the room at runtime.
    ///
    ///   MedSim ▸ Create Simulation Scene
    ///   Unity.exe -batchmode -quit -projectPath unity -executeMethod MedSim.EditorTools.SceneBuilder.Create
    /// </summary>
    public static class SceneBuilder
    {
        public const string ScenePath = "Assets/Scenes/MedicalSim.unity";

        [MenuItem("MedSim/Create Simulation Scene", priority = 2)]
        public static void Create()
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var bootstrap = new GameObject("Simulation");
            bootstrap.AddComponent<SimulationBootstrap>();

            var cameraObject = new GameObject("Main Camera") { tag = "MainCamera" };
            var camera = cameraObject.AddComponent<Camera>();
            cameraObject.AddComponent<AudioListener>();
            camera.fieldOfView = 68f;
            camera.nearClipPlane = 0.05f;
            camera.farClipPlane = 60f;
            camera.clearFlags = CameraClearFlags.SolidColor;
            camera.backgroundColor = Palette.Background;
            cameraObject.transform.position = RoomLayout.CameraStart;
            cameraObject.transform.LookAt(RoomLayout.CameraLookAt);
            cameraObject.AddComponent<DesktopCameraRig>();

            var lightObject = new GameObject("Key Light");
            var light = lightObject.AddComponent<Light>();
            light.type = LightType.Directional;
            light.intensity = 0.35f;
            light.color = new Color(0.86f, 0.93f, 1f);
            lightObject.transform.rotation = Quaternion.Euler(52f, -28f, 0f);

            if (!Directory.Exists("Assets/Scenes")) Directory.CreateDirectory("Assets/Scenes");

            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
            AssetDatabase.SaveAssets();

            Debug.Log($"[MedSim] scene written to {ScenePath}");
        }
    }
}
