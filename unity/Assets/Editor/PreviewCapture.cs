using System.IO;
using MedSim.Core;
using MedSim.Runtime;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using SimulationMode = MedSim.Core.SimulationMode;

namespace MedSim.EditorTools
{
    /// <summary>
    /// Renders the room from the player's start position to `unity/preview.png`.
    /// Used to check the port visually without a headset:
    ///
    ///   Unity.exe -batchmode -projectPath unity -executeMethod MedSim.EditorTools.PreviewCapture.Capture
    ///
    /// Must run without `-nographics`, otherwise there is no device to render to.
    /// </summary>
    public static class PreviewCapture
    {
        private const int Width = 1280;
        private const int Height = 800;

        /// <summary>
        /// Temporary diagnostic: renders four TextMesh orientations labelled A-D so
        /// the correct one can be picked by eye.
        /// </summary>
        [MenuItem("MedSim/Render Text Probe", priority = 4)]
        public static void TextProbe()
        {
            EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var cameraObject = new GameObject("Probe Camera");
            var camera = cameraObject.AddComponent<Camera>();
            camera.fieldOfView = 50f;
            camera.clearFlags = CameraClearFlags.SolidColor;
            camera.backgroundColor = Color.black;
            cameraObject.transform.position = new Vector3(0f, 0f, 2.6f);
            cameraObject.transform.LookAt(Vector3.zero);

            var lightObject = new GameObject("Probe Light");
            var light = lightObject.AddComponent<Light>();
            light.type = LightType.Directional;
            light.intensity = 1f;
            lightObject.transform.rotation = Quaternion.Euler(30f, 20f, 0f);

            var variants = new (string name, Quaternion rotation, Vector3 scale)[]
            {
                ("A identity", Quaternion.identity, Vector3.one),
                ("B rot180", Quaternion.Euler(0f, 180f, 0f), Vector3.one),
                ("C rot180+flipX", Quaternion.Euler(0f, 180f, 0f), new Vector3(-1f, 1f, 1f)),
                ("D flipX", Quaternion.identity, new Vector3(-1f, 1f, 1f)),
            };

            for (var i = 0; i < variants.Length; i += 1)
            {
                var x = -1.05f + i * 0.7f;
                var go = new GameObject($"Probe{i}");
                go.transform.localPosition = new Vector3(x, 0f, 0f);
                go.transform.localRotation = variants[i].rotation;
                go.transform.localScale = variants[i].scale;

                var mesh = go.AddComponent<TextMesh>();
                mesh.font = WorldText.Font;
                mesh.fontSize = 64;
                mesh.characterSize = 0.012f;
                mesh.anchor = TextAnchor.MiddleCenter;
                mesh.alignment = TextAlignment.Center;
                mesh.color = Color.white;
                mesh.text = $"{variants[i].name}\nABC 123";
                go.GetComponent<MeshRenderer>().sharedMaterial = WorldText.Font.material;
            }

            var renderTexture = new RenderTexture(1200, 400, 24);
            camera.targetTexture = renderTexture;
            camera.Render();
            RenderTexture.active = renderTexture;
            var texture = new Texture2D(1200, 400, TextureFormat.RGB24, false);
            texture.ReadPixels(new Rect(0f, 0f, 1200, 400), 0, 0);
            texture.Apply();
            RenderTexture.active = null;
            Save(texture, "probe.png");
        }

        /// <summary>
        /// Saves the framebuffer as read. Earlier versions flipped this horizontally
        /// because the first captures looked wrong; a probe with a red cube at +X
        /// and a blue one at -X proved ReadPixels is not mirrored, so the flip was
        /// what made every capture lie about the room — and what the text tuning had
        /// been compensating for. This is now what the headset shows.
        /// </summary>
        private static void Save(Texture2D source, string fileName)
        {
            var image = new Texture2D(source.width, source.height, TextureFormat.RGB24, false);
            image.SetPixels(source.GetPixels());
            image.Apply();

            var path = Path.GetFullPath(Path.Combine(Application.dataPath, "..", fileName));
            File.WriteAllBytes(path, image.EncodeToPNG());
            Debug.Log($"[MedSim] wrote {path}");
        }

        /// <summary>Render of the intro view with the tablet menu up.</summary>
        [MenuItem("MedSim/Render Tablet Menu", priority = 6)]
        public static void CaptureMenu()
        {
            EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var root = new GameObject("Preview Root");
            var kit = new MeshKit(root.transform);
            RoomBuilder.Build(kit);

            // The tablet is held by the player now, so the preview needs a head to
            // hang it from at the start point.
            var head = new GameObject("Preview Head");
            head.transform.SetParent(root.transform, false);
            head.transform.position = RoomLayout.CameraStart;
            head.transform.rotation = Quaternion.LookRotation(
                (RoomLayout.CameraLookAt - RoomLayout.CameraStart).normalized, Vector3.up);

            var menu = head.AddComponent<TabletMenu>();
            menu.Build(kit, head.transform, new Settings(null));
            menu.Show();
            menu.Refresh();

            Render(root.transform, RoomLayout.CameraStart, RoomLayout.CameraLookAt, 68f, 1280, 800, "menu.png");
        }

        /// <summary>Render of the analytics board with a representative report.</summary>
        [MenuItem("MedSim/Render Debrief", priority = 7)]
        public static void CaptureDebrief()
        {
            EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var root = new GameObject("Preview Root");
            var kit = new MeshKit(root.transform);
            RoomBuilder.Build(kit);

            var boardObject = new GameObject("Debrief");
            var board = boardObject.AddComponent<DebriefBoard>();
            board.Build(kit, root.transform);

            var report = new RunReport
            {
                ScenarioId = "anaphylaxis",
                Label = "Anaphylaxis",
                Mode = SimulationMode.Certification,
                Outcome = "success",
                Success = true,
                DurationSeconds = 41.6f,
                GameplaySeconds = 41.6f,
                ResponseSeconds = 3.2f,
                ResponseLabel = "RAPID",
                BenchmarkSeconds = 8f,
                TechnicalProficiency = 85,
                Grade = "PROFICIENT",
                IncorrectSelections = 1,
                CorrectPlacements = 2,
                GrabCount = 3,
                RequiredToolLabel = "EpiPen",
            };
            report.Steps.Add(new ReportStep { Label = "Hold the EpiPen on the right thigh for 3 seconds.", Done = true, Stage = "Anaphylaxis" });
            report.Stages.Add(new ReportStage { Label = "Anaphylaxis", Done = true, StepsDone = 1, StepsTotal = 1 });

            board.Show(report);

            // The board is parented to the preview root, not to the component host,
            // so its hang point is known from the layout rather than looked up.
            var boardPosition = new Vector3(0f, 1.55f, -0.15f);
            Render(root.transform, RoomLayout.CameraStart, boardPosition, 50f, 1280, 760, "debrief.png");
        }

        private static void Render(Transform root, Vector3 cameraPosition, Vector3 lookAt, float fov, int width, int height, string fileName)
        {
            var cameraObject = new GameObject("Capture Camera");
            var camera = cameraObject.AddComponent<Camera>();
            camera.fieldOfView = fov;
            camera.nearClipPlane = 0.02f;
            camera.clearFlags = CameraClearFlags.SolidColor;
            camera.backgroundColor = Palette.Background;
            cameraObject.transform.position = cameraPosition;
            cameraObject.transform.LookAt(lookAt);

            var renderTexture = new RenderTexture(width, height, 24);
            camera.targetTexture = renderTexture;
            camera.Render();
            RenderTexture.active = renderTexture;
            var texture = new Texture2D(width, height, TextureFormat.RGB24, false);
            texture.ReadPixels(new Rect(0f, 0f, width, height), 0, 0);
            texture.Apply();
            RenderTexture.active = null;
            Save(texture, fileName);
        }

        /// <summary>Close-up of the instruction panel, to check its facing and text.</summary>
        [MenuItem("MedSim/Render Panel", priority = 5)]
        public static void CapturePanel()
        {
            EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var root = new GameObject("Preview Root");
            var kit = new MeshKit(root.transform);
            RoomBuilder.Build(kit);

            var panel = new ScenarioPanelView();
            panel.Build(kit, root.transform);
            panel.UpdateView(new ScenarioViewModel
            {
                Mode = SimulationMode.Training,
                StageLabel = "Anaphylaxis",
                StageIndex = 0,
                StageCount = 1,
                DisplayTime = 12f,
                Steps = new System.Collections.Generic.List<StepView>
                {
                    new StepView { Label = "Hold the EpiPen on the right thigh for 3 seconds.", Done = false },
                },
                Progress = "INJECT 0.0 / 3.0 s",
                Status = "running",
            });

            var anchor = RoomLayout.PanelAnchor;
            var cameraObject = new GameObject("Panel Camera");
            var camera = cameraObject.AddComponent<Camera>();
            camera.fieldOfView = 40f;
            camera.nearClipPlane = 0.02f;
            camera.clearFlags = CameraClearFlags.SolidColor;
            camera.backgroundColor = Palette.Background;
            cameraObject.transform.position = anchor + (RoomLayout.CameraStart - anchor).normalized * 1.7f;
            cameraObject.transform.LookAt(anchor);

            var renderTexture = new RenderTexture(1100, 740, 24);
            camera.targetTexture = renderTexture;
            camera.Render();
            RenderTexture.active = renderTexture;
            var texture = new Texture2D(1100, 740, TextureFormat.RGB24, false);
            texture.ReadPixels(new Rect(0f, 0f, 1100, 740), 0, 0);
            texture.Apply();
            RenderTexture.active = null;
            Save(texture, "panel.png");
        }

        /// <summary>Close-up of the headwall monitor, for checking text rendering.</summary>
        [MenuItem("MedSim/Render Monitor Close-up", priority = 5)]
        public static void CaptureMonitor()
        {
            EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var root = new GameObject("Preview Root");
            var kit = new MeshKit(root.transform);
            RoomBuilder.Build(kit);

            var monitor = new VitalsMonitorView();
            monitor.Build(kit, root.transform);
            var patient = new PatientState();
            patient.SetVital("heartRate", 128f).SetVital("oxygenSaturation", 86f).SetVital("bloodVolume", 4.1f);
            monitor.Configure(patient, null);
            monitor.Refresh();

            var cameraObject = new GameObject("Close-up Camera");
            var camera = cameraObject.AddComponent<Camera>();
            camera.fieldOfView = 44f;
            camera.nearClipPlane = 0.02f;
            camera.clearFlags = CameraClearFlags.SolidColor;
            camera.backgroundColor = Palette.Background;
            cameraObject.transform.position = RoomLayout.MonitorAnchor + new Vector3(0.05f, 0.02f, 1.55f);
            cameraObject.transform.LookAt(RoomLayout.MonitorAnchor);

            var renderTexture = new RenderTexture(1000, 620, 24);
            camera.targetTexture = renderTexture;
            camera.Render();
            RenderTexture.active = renderTexture;
            var texture = new Texture2D(1000, 620, TextureFormat.RGB24, false);
            texture.ReadPixels(new Rect(0f, 0f, 1000, 620), 0, 0);
            texture.Apply();
            RenderTexture.active = null;
            Save(texture, "closeup.png");
        }

        /// <summary>Everything at once, for one batchmode pass.</summary>
        [MenuItem("MedSim/Render All", priority = 2)]
        public static void CaptureAll()
        {
            Capture();
            CapturePatient();
            CapturePanel();
            CaptureMonitor();
            CaptureMenu();
            CaptureDebrief();
        }

        /// <summary>Close-up of the patient from the side, to judge the body.</summary>
        [MenuItem("MedSim/Render Patient", priority = 4)]
        public static void CapturePatient()
        {
            EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var root = new GameObject("Preview Root");
            var kit = new MeshKit(root.transform);
            RoomBuilder.Build(kit);
            PatientBuilder.Build(kit, root.transform);

            var cameraObject = new GameObject("Patient Camera");
            var camera = cameraObject.AddComponent<Camera>();
            camera.fieldOfView = 52f;
            camera.nearClipPlane = 0.02f;
            camera.clearFlags = CameraClearFlags.SolidColor;
            camera.backgroundColor = Palette.Background;
            cameraObject.transform.position = new Vector3(1.95f, 1.72f, -0.35f);
            cameraObject.transform.LookAt(new Vector3(0f, 0.95f, -0.05f));

            var renderTexture = new RenderTexture(1100, 700, 24);
            camera.targetTexture = renderTexture;
            camera.Render();
            RenderTexture.active = renderTexture;
            var texture = new Texture2D(1100, 700, TextureFormat.RGB24, false);
            texture.ReadPixels(new Rect(0f, 0f, 1100, 700), 0, 0);
            texture.Apply();
            RenderTexture.active = null;
            Save(texture, "patient.png");
        }

        [MenuItem("MedSim/Render Preview", priority = 3)]
        public static void Capture()
        {
            EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var root = new GameObject("Preview Root");
            var kit = new MeshKit(root.transform);

            RoomBuilder.Build(kit);
            PatientBuilder.Build(kit, root.transform);
            ToolTableBuilder.Build(kit, root.transform);

            var monitor = new VitalsMonitorView();
            monitor.Build(kit, root.transform);
            var patient = new PatientState();
            patient.SetVital("heartRate", 128f).SetVital("oxygenSaturation", 86f).SetVital("bloodVolume", 4.1f);
            monitor.Configure(patient, null);
            monitor.Refresh();

            var panel = new ScenarioPanelView();
            panel.Build(kit, root.transform);
            panel.UpdateView(new ScenarioViewModel
            {
                Mode = SimulationMode.Training,
                StageLabel = "Anaphylaxis",
                StageIndex = 0,
                StageCount = 1,
                DisplayTime = 12f,
                Steps = new System.Collections.Generic.List<StepView>
                {
                    new StepView { Label = "Hold the EpiPen on the right thigh for 3 seconds.", Done = false },
                },
                Progress = "INJECT 0.0 / 3.0 s",
                Status = "running",
            });

            var cameraObject = new GameObject("Preview Camera");
            var camera = cameraObject.AddComponent<Camera>();
            camera.fieldOfView = 68f;
            camera.nearClipPlane = 0.05f;
            camera.clearFlags = CameraClearFlags.SolidColor;
            camera.backgroundColor = Palette.Background;
            cameraObject.transform.position = RoomLayout.CameraStart;
            cameraObject.transform.LookAt(RoomLayout.CameraLookAt);

            var renderTexture = new RenderTexture(Width, Height, 24);
            camera.targetTexture = renderTexture;
            camera.Render();

            RenderTexture.active = renderTexture;
            var texture = new Texture2D(Width, Height, TextureFormat.RGB24, false);
            texture.ReadPixels(new Rect(0f, 0f, Width, Height), 0, 0);
            texture.Apply();
            RenderTexture.active = null;
            Save(texture, "preview.png");
        }
    }
}
