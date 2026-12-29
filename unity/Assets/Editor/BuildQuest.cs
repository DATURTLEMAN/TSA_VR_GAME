using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace MedSim.EditorTools
{
    /// <summary>
    /// Builds the installable Quest APK.
    ///
    ///   MedSim ▸ Build Quest APK
    ///   Unity.exe -batchmode -quit -projectPath unity -buildTarget Android \
    ///             -executeMethod MedSim.EditorTools.BuildQuest.BuildApk
    ///
    /// Writes `Build/MedSim.apk`, which installs with `adb install -r` or SideQuest.
    /// </summary>
    public static class BuildQuest
    {
        private const string OutputDirectory = "Build";
        private const string OutputFile = "Build/MedSim.apk";

        [MenuItem("MedSim/Build Quest APK", priority = 20)]
        public static void BuildApk()
        {
            QuestSetup.ConfigureForQuest();

            if (!File.Exists(SceneBuilder.ScenePath))
            {
                SceneBuilder.Create();
            }

            if (EditorBuildSettings.scenes.All(scene => scene.path != SceneBuilder.ScenePath))
            {
                EditorBuildSettings.scenes = new[]
                {
                    new EditorBuildSettingsScene(SceneBuilder.ScenePath, true),
                };
            }

            if (!Directory.Exists(OutputDirectory)) Directory.CreateDirectory(OutputDirectory);

            var options = new BuildPlayerOptions
            {
                scenes = new[] { SceneBuilder.ScenePath },
                locationPathName = OutputFile,
                target = BuildTarget.Android,
                options = BuildOptions.None,
            };

            var report = BuildPipeline.BuildPlayer(options);
            var summary = report.summary;

            Debug.Log($"[MedSim] build {summary.result} — {summary.totalSize / (1024 * 1024)} MB, " +
                      $"{summary.totalErrors} errors, {summary.totalWarnings} warnings, {summary.totalTime}");

            if (summary.result != BuildResult.Succeeded)
            {
                EditorApplication.Exit(1);
            }
        }
    }
}
