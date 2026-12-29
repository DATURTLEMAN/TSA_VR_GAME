using System.IO;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.XR.Management;
using UnityEditor.XR.Management.Metadata;
using UnityEditor.XR.OpenXR.Features;
using UnityEngine;
using UnityEngine.XR.Management;
using UnityEngine.XR.OpenXR;

namespace MedSim.EditorTools
{
    /// <summary>
    /// One-click configuration for a Meta Quest build.
    ///
    /// Doing this by hand means a platform switch, four player settings, enabling
    /// the OpenXR loader and turning on the Meta Quest feature plus its controller
    /// profiles. The script does the same work through the same APIs the Editor UI
    /// uses, so it can also be run headlessly:
    ///
    ///   Unity.exe -batchmode -quit -projectPath unity \
    ///             -executeMethod MedSim.EditorTools.QuestSetup.ConfigureForQuest
    /// </summary>
    public static class QuestSetup
    {
        public const string PackageId = "com.medsim.vr";
        public const string OpenXRLoaderType = "UnityEngine.XR.OpenXR.OpenXRLoader";

        private static readonly string[] QuestFeatures =
        {
            "com.unity.openxr.feature.metaquest",
            "com.unity.openxr.feature.input.oculustouch",
            "com.unity.openxr.feature.input.metaquestpro",
            "com.unity.openxr.feature.input.metaquestplus",
        };

        [MenuItem("MedSim/Configure Quest Build", priority = 0)]
        public static void ConfigureForQuest()
        {
            ConfigurePlayerSettings();
            ConfigureXr();

            AssetDatabase.SaveAssets();
            Debug.Log("[MedSim] Quest build configured: Android/ARM64/IL2CPP, OpenXR with Meta Quest features.");
        }

        [MenuItem("MedSim/Report Build Settings", priority = 1)]
        public static void ReportBuildSettings()
        {
            var general = XRGeneralSettingsPerBuildTarget.XRGeneralSettingsForBuildTarget(BuildTargetGroup.Android);
            var loaderNames = new System.Collections.Generic.List<string>();
            if (general?.Manager != null)
            {
                foreach (var loader in general.Manager.activeLoaders)
                {
                    loaderNames.Add(loader == null ? "null" : loader.name);
                }
            }

            var openxr = OpenXRSettings.GetSettingsForBuildTargetGroup(BuildTargetGroup.Android);
            var enabled = "missing";
            if (openxr != null)
            {
                var names = new System.Collections.Generic.List<string>();
                foreach (var feature in openxr.GetFeatures())
                {
                    if (feature != null && feature.enabled) names.Add(feature.name);
                }
                enabled = names.Count == 0 ? "none" : string.Join(", ", names);
            }

            Debug.Log($"[MedSim] active target={EditorUserBuildSettings.activeBuildTarget} " +
                      $"package={PlayerSettings.GetApplicationIdentifier(NamedBuildTarget.Android)} " +
                      $"backend={PlayerSettings.GetScriptingBackend(NamedBuildTarget.Android)} " +
                      $"arch={PlayerSettings.Android.targetArchitectures} " +
                      $"minSdk={PlayerSettings.Android.minSdkVersion} " +
                      $"orientation={PlayerSettings.defaultInterfaceOrientation} " +
                      $"loaders={(loaderNames.Count == 0 ? "none" : string.Join(", ", loaderNames))} " +
                      $"features={enabled}");
        }

        private static void ConfigurePlayerSettings()
        {
            PlayerSettings.companyName = "MedSim";
            PlayerSettings.productName = "VR Medical Simulation";
            PlayerSettings.SetApplicationIdentifier(NamedBuildTarget.Android, PackageId);

            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel32;
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.SetScriptingBackend(NamedBuildTarget.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.SetIl2CppCompilerConfiguration(NamedBuildTarget.Android, Il2CppCompilerConfiguration.Release);

            PlayerSettings.defaultInterfaceOrientation = UIOrientation.LandscapeLeft;
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.use32BitDisplayBuffer = true;
            PlayerSettings.Android.blitType = AndroidBlitType.Never;

            // Quest 3 / 2 both support OpenGL ES 3; keeping Vulkan first matches
            // Meta's guidance for Unity 6 builds.
            PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[]
            {
                UnityEngine.Rendering.GraphicsDeviceType.Vulkan,
                UnityEngine.Rendering.GraphicsDeviceType.OpenGLES3,
            });
        }

        private static void ConfigureXr()
        {
            if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.Android)
            {
                EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.Android, BuildTarget.Android);
            }

            var perBuildTarget = GetOrCreatePerBuildTargetSettings();

            if (!perBuildTarget.HasSettingsForBuildTarget(BuildTargetGroup.Android))
            {
                perBuildTarget.CreateDefaultSettingsForBuildTarget(BuildTargetGroup.Android);
            }

            var general = perBuildTarget.SettingsForBuildTarget(BuildTargetGroup.Android);
            if (general == null)
            {
                Debug.LogError("[MedSim] Could not create XR settings for Android.");
                return;
            }

            general.InitManagerOnStart = true;

            if (general.Manager == null)
            {
                var manager = ScriptableObject.CreateInstance<XRManagerSettings>();
                manager.name = "Android XR Manager";
                AssetDatabase.AddObjectToAsset(manager, perBuildTarget);
                general.Manager = manager;
            }

            XRPackageMetadataStore.AssignLoader(general.Manager, OpenXRLoaderType, BuildTargetGroup.Android);

            FeatureHelpers.RefreshFeatures(BuildTargetGroup.Android);
            foreach (var featureId in QuestFeatures)
            {
                var feature = FeatureHelpers.GetFeatureWithIdForBuildTarget(BuildTargetGroup.Android, featureId);
                if (feature == null)
                {
                    Debug.LogWarning($"[MedSim] OpenXR feature not found: {featureId}");
                    continue;
                }

                feature.enabled = true;
            }

            EditorUtility.SetDirty(general);
            EditorUtility.SetDirty(perBuildTarget);
        }

        private static XRGeneralSettingsPerBuildTarget GetOrCreatePerBuildTargetSettings()
        {
            if (EditorBuildSettings.TryGetConfigObject(
                    XRGeneralSettings.settingsKey,
                    out XRGeneralSettingsPerBuildTarget existing) &&
                existing != null)
            {
                return existing;
            }

            const string directory = "Assets/XR/Settings";
            if (!Directory.Exists(directory)) Directory.CreateDirectory(directory);

            var settings = ScriptableObject.CreateInstance<XRGeneralSettingsPerBuildTarget>();
            AssetDatabase.CreateAsset(settings, $"{directory}/XRGeneralSettingsPerBuildTarget.asset");
            EditorBuildSettings.AddConfigObject(XRGeneralSettings.settingsKey, settings, true);
            return settings;
        }
    }
}
