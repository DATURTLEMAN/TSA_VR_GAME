using MedSim.Core;
using MedSim.Runtime;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using SimulationMode = MedSim.Core.SimulationMode;

namespace MedSim.EditorTools
{
    /// <summary>
    /// Temporary: proves the tablet's hit testing lands on the button under the ray,
    /// without needing a headset to point at it.
    /// </summary>
    public static class TabletClickTest
    {
        [MenuItem("MedSim/Test Tablet Clicks")]
        public static void Run()
        {
            EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var root = new GameObject("Test Root");
            var kit = new MeshKit(root.transform);

            var head = new GameObject("Head");
            head.transform.SetParent(root.transform, false);
            head.transform.position = RoomLayout.CameraStart;
            head.transform.rotation = Quaternion.LookRotation(
                (RoomLayout.CameraLookAt - RoomLayout.CameraStart).normalized, Vector3.up);

            var menu = head.AddComponent<TabletMenu>();
            menu.Build(kit, head.transform, new Settings(null));
            menu.Show();

            string selected = null;
            var mode = SimulationMode.Training;
            menu.ScenarioSelected += (id, m) =>
            {
                selected = id;
                mode = m;
            };

            var reselected = false;
            menu.ResetRequested += () => reselected = true;

            Physics.SyncTransforms();

            // Row 2 is Anaphylaxis; row centres are at layout y = 118 + 42*i + 19.
            var rowCentre = Point(256f, 118f + 42f * 1f + 19f);
            var origin = head.transform.position;
            var ray = new Ray(origin, (rowCentre - origin).normalized);

            var collider = menu.GetComponentInChildren<BoxCollider>();
            if (collider != null)
            {
                var bounds = collider.bounds;
                Debug.Log($"[Tablet] collider at {bounds.center.ToString("F3")} size {bounds.size.ToString("F3")} " +
                          $"target {rowCentre.ToString("F3")}");
            }
            else
            {
                Debug.Log("[Tablet] no collider found on the tablet");
            }

            Debug.Log($"[Tablet] raycast any = {Physics.Raycast(ray, out var anyHit, 5f)} " +
                      $"hit {(anyHit.collider != null ? anyHit.collider.name : "nothing")} " +
                      $"distance {anyHit.distance:F3}");

            var hit = menu.TryClick(ray);
            Debug.Log($"[Tablet] row click consumed={hit} selected={selected ?? "none"} " +
                      $"mode={mode} at {menu.LastClickPoint.ToString("F1")} (wanted 256, 179)");

            // Certification tab.
            selected = null;
            var tabPoint = Point(180f + 76f, 64f + 16f);
            hit = menu.TryClick(new Ray(origin, (tabPoint - origin).normalized));
            Debug.Log($"[Tablet] tab click consumed={hit}");

            var certRow = Point(256f, 118f + 19f);
            hit = menu.TryClick(new Ray(origin, (certRow - origin).normalized));
            Debug.Log($"[Tablet] cert row consumed={hit} selected={selected ?? "none"} mode={mode}");

            // Settings tab, then the reset row on its second page.
            menu.SetMode(SimulationMode.Menu);
            var settingsPoint = Point(340f + 76f, 64f + 16f);
            hit = menu.TryClick(new Ray(origin, (settingsPoint - origin).normalized));
            Debug.Log($"[Tablet] settings tab consumed={hit}");

            var nextPoint = Point(138f + 55f, 336f + 14f);
            hit = menu.TryClick(new Ray(origin, (nextPoint - origin).normalized));
            Debug.Log($"[Tablet] next page consumed={hit}");

            var resetPoint = Point(256f, 118f + 42f + 19f);
            hit = menu.TryClick(new Ray(origin, (resetPoint - origin).normalized));
            Debug.Log($"[Tablet] reset row consumed={hit} resetFired={reselected}");
        }

        /// <summary>Layout pixel → world point on the tablet's screen plane.</summary>
        private static Vector3 Point(float px, float py)
        {
            var menu = Object.FindAnyObjectByType<TabletMenu>();
            var screen = menu.transform.Find("SimulationMenu/Content") ?? menu.transform;
            var local = new Vector3(
                (px - 256f) / RoomLayout.TabletPixelsPerMetre,
                (192f - py) / RoomLayout.TabletPixelsPerMetre,
                -0.003f);
            return screen.TransformPoint(local);
        }
    }
}
