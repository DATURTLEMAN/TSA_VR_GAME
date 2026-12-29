using System;
using System.Collections.Generic;
using System.Globalization;
using MedSim.Core;

namespace MedSim.CoreCheck
{
    /// <summary>
    /// Headless parity checks for the C# port. Runs the same numbers the web build
    /// produces: the physiology model, catalog data, the four step verbs, the
    /// certification countdown, scoring and settings persistence.
    /// </summary>
    internal static class Program
    {
        private static int passed;
        private static int failed;

        private static void Check(string name, bool ok, string detail = "")
        {
            if (ok)
            {
                passed += 1;
                Console.WriteLine($"  PASS  {name}");
            }
            else
            {
                failed += 1;
                Console.WriteLine($"  FAIL  {name}   {detail}");
            }
        }

        private static bool Near(float a, float b, float epsilon = 0.001f) => Math.Abs(a - b) <= epsilon;

        private static int Main()
        {
            Console.WriteLine("MedSim core parity checks\n");

            PatientModelChecks();
            Console.WriteLine();
            CatalogChecks();
            Console.WriteLine();
            HoldScenarioChecks();
            Console.WriteLine();
            PressScenarioChecks();
            Console.WriteLine();
            CertificationChecks();
            Console.WriteLine();
            AnalyticsChecks();
            Console.WriteLine();
            SettingsChecks();

            Console.WriteLine($"\n{passed} passed, {failed} failed");
            return failed == 0 ? 0 : 1;
        }

        private static void PatientModelChecks()
        {
            var patient = new PatientState();
            Check("patient starts at baseline 72/98/5", Near(patient.Vitals.HeartRate, 72) && Near(patient.Vitals.OxygenSaturation, 98) && Near(patient.Vitals.BloodVolume, 5f));

            var snapshot = patient.Snapshot();
            Check("snapshot has three vitals in order", snapshot.Count == 3 && snapshot[0].Key == "heartRate" && snapshot[1].Key == "oxygenSaturation" && snapshot[2].Key == "bloodVolume");
            Check("blood volume formats to two decimals", snapshot[2].Display == "5.00", snapshot[2].Display);

            patient.SetSimulating(true).SetBleedingRate(0.09f);
            for (var i = 0; i < 10; i += 1) patient.Tick(0.2f);

            // 0.09 L/min for 2 s of simulated time.
            Check("bleeding removes 0.18 L over 2 s", Near(patient.Vitals.BloodVolume, 4.82f), patient.Vitals.BloodVolume.ToString("F3", CultureInfo.InvariantCulture));
            Check("compensatory heart rate rises", patient.Vitals.HeartRate > 72.5f, patient.Vitals.HeartRate.ToString("F2", CultureInfo.InvariantCulture));
            Check("saturation falls", patient.Vitals.OxygenSaturation < 97.9f, patient.Vitals.OxygenSaturation.ToString("F2", CultureInfo.InvariantCulture));

            patient.SetBleedingRate(0).Reset().SetSimulating(false);
            Check("reset restores baseline", Near(patient.Vitals.HeartRate, 72) && Near(patient.Vitals.BloodVolume, 5f));

            patient.SetStressTargets(new StressTargets(152, 70)).SetSimulating(true);
            for (var i = 0; i < 40; i += 1) patient.Tick(0.2f);
            Check("stress targets pull vitals toward them", patient.Vitals.HeartRate > 100f && patient.Vitals.OxygenSaturation < 92f);

            var threw = false;
            try { patient.SetVital("nope", 1); } catch (ArgumentException) { threw = true; }
            Check("unknown vital throws", threw);
        }

        private static void CatalogChecks()
        {
            Check("ten scenarios", ScenarioCatalog.All.Count == 10, ScenarioCatalog.All.Count.ToString());
            Check("ten training entries", ScenarioCatalog.TrainingEntries.Count == 10, ScenarioCatalog.TrainingEntries.Count.ToString());
            Check("five certification entries", ScenarioCatalog.CertificationEntries.Count == 5, ScenarioCatalog.CertificationEntries.Count.ToString());
            Check("comprehensive certification caps at 180 s", Near(ScenarioCatalog.Get("comprehensive").TimeLimit, 180f));
            Check("comprehensive certification row says 3 min", ScenarioCatalog.CertificationEntries[4].Detail.StartsWith("3 min"), ScenarioCatalog.CertificationEntries[4].Detail);
            Check("anaphylaxis caps at 45 s", Near(ScenarioCatalog.Get("anaphylaxis").TimeLimit, 45f));
            Check("unknown scenario is null", ScenarioCatalog.Get("nope") == null);

            var anaphylaxis = ScenarioCatalog.Get("anaphylaxis");
            Check("anaphylaxis has one stage and one step", anaphylaxis.Stages.Length == 1 && anaphylaxis.Stages[0].Steps.Length == 1);
            Check("epipen step holds for 3 s on the thigh", anaphylaxis.Stages[0].Steps[0].Action == StepAction.Hold && Near(anaphylaxis.Stages[0].Steps[0].Seconds, 3f) && anaphylaxis.Stages[0].Steps[0].Zone == "thigh");
            Check("first tool step is the epipen", ScenarioCatalog.FirstToolStep(anaphylaxis)?.Tool == "epipen");

            var comprehensive = ScenarioCatalog.Get("comprehensive");
            Check("comprehensive has five stages", comprehensive.Stages.Length == 5);
            Check("hemorrhage stage bleeds at 0.09", Near(ScenarioCatalog.Get("trauma").Stages[0].BleedRate, 0.09f));
            Check("airway stage is the guided one", ScenarioCatalog.Get("airway").Stages[0].Guide);
            Check("wound closure raises the drape", ScenarioCatalog.Get("woundClosure").Stages[0].Drape);
        }

        private static void HoldScenarioChecks()
        {
            var world = new TestWorld();
            var system = world.CreateScenarioSystem();
            system.Start("anaphylaxis", SimulationMode.Training);

            Check("run is running in training", system.Running && system.Mode == SimulationMode.Training);
            Check("training has no countdown", Near(system.Remaining, 0f));
            Check("first prompt names the epipen", system.CurrentStep.Tool == "epipen");

            // The interaction layer records the grab in the web build; mirror that so
            // the response-time part of the score is exercised.
            world.Analytics.RecordToolGrab("epipen", "EpiPen");

            // Hold the epipen on the thigh for the required three seconds.
            world.Interaction.HeldToolId = "epipen";
            world.Interaction.ContactZone = "thigh";
            for (var i = 0; i < 20 && system.Running; i += 1) system.Update(0.2f);

            Check("hold step completes the stage", system.State == "success", system.State);
            Check("patient stopped bleeding", Near(world.Patient.BleedingRate, 0f));
            Check("tray marked the epipen placed", world.Tray.IsPlaced("epipen"));

            var report = world.LastReport;
            Check("report exists", report != null);
            if (report != null)
            {
                Check("report is a success", report.Success && report.Outcome == "success");
                Check("report keeps the scenario label", report.Label == "Anaphylaxis", report.Label);
                Check("report counts the finished step", report.Steps.Count == 1 && report.Steps[0].Done);
                Check("report carries the stage summary", report.Stages.Count == 1 && report.Stages[0].Done);
                Check("clean run scores 100", report.TechnicalProficiency == 100, report.TechnicalProficiency.ToString());
            }
        }

        private static void PressScenarioChecks()
        {
            var world = new TestWorld();
            var system = world.CreateScenarioSystem();
            system.Start("hemorrhage", SimulationMode.Training);

            Check("training bleed is scaled to 0.45", Near(world.Patient.BleedingRate, 0.09f * 0.45f));

            world.Interaction.HeldToolId = "tourniquet";
            world.Interaction.PlaceHeld("arm");
            world.Interaction.HeldToolId = null;
            system.Update(0.2f);

            Check("placement advances to the windlass step", system.CurrentStep?.Id == "windlass", system.CurrentStep?.Id ?? "null");

            system.Update(0.2f);
            Check("windlass prompt shows 0 of 4 clicks", system.ViewModel().Progress.Contains("0 / 4"), system.ViewModel().Progress);

            for (var i = 0; i < 4; i += 1)
            {
                world.Interaction.TriggerPresses += 1;
                system.Update(0.1f);
            }

            Check("four clicks complete the run", system.State == "success", system.State);
            Check("success clears the bleeding rate", Near(world.Patient.BleedingRate, 0f));
        }

        private static void CertificationChecks()
        {
            var world = new TestWorld();
            var system = world.CreateScenarioSystem();
            system.Start("anaphylaxis", SimulationMode.Certification);

            Check("certification counts down from 45 s", Near(system.Remaining, 45f));
            Check("certification hides hints", !system.HintsEnabled);
            Check("highlights never show in certification", world.Highlights.Shows == 0, world.Highlights.Shows.ToString());

            for (var i = 0; i < 300 && system.Running; i += 1) system.Update(0.2f);

            Check("timer expiry fails the run", system.State == "failure", system.State);
            Check("failure reason matches the web build", system.FailureReason == "Time expired — the patient was not stabilized in time.", system.FailureReason);

            var report = world.LastReport;
            Check("failed report is not a success", report != null && !report.Success);
            Check("failed run is capped at 40 proficiency", report != null && report.TechnicalProficiency <= 40, report?.TechnicalProficiency.ToString());
            Check("report records the gameplay clock", report != null && Near(report.GameplaySeconds, 45f, 0.5f), report?.GameplaySeconds.ToString("F2", CultureInfo.InvariantCulture));
        }

        private static void AnalyticsChecks()
        {
            var clock = 0.0;
            var analytics = new SessionAnalytics(() => clock, () => new DateTime(2026, 10, 25, 12, 0, 0, DateTimeKind.Utc));
            analytics.Begin("anaphylaxis", "Anaphylaxis", SimulationMode.Certification, "epipen", "EpiPen");

            clock = 2.0;
            analytics.RecordToolGrab("tourniquet", "Tourniquet");
            clock = 3.0;
            analytics.RecordToolGrab("epipen", "EpiPen");
            clock = 5.0;
            analytics.RecordPlacement("epipen", "thigh", true, "EpiPen", "Thigh");
            clock = 6.0;
            analytics.RecordPlacement("tourniquet", "thigh", false, "Tourniquet", "Thigh");

            var report = analytics.End("success", 12f, "", new List<ReportStep>(), new List<ReportStage>());
            Check("response time is the first correct grab", report != null && Near(report.ResponseSeconds, 3f));
            Check("two selections are counted as incorrect", report != null && report.IncorrectSelections == 2, report?.IncorrectSelections.ToString());
            Check("proficiency deducts for the wrong grab and placement", report != null && report.TechnicalProficiency == 65, report?.TechnicalProficiency.ToString());
            Check("one correct placement recorded", report != null && report.CorrectPlacements == 1);
            Check("start timestamp is ISO-8601 UTC", report != null && report.StartedAt.EndsWith("Z") && report.StartedAt.Contains("T"), report?.StartedAt);
            Check("benchmark is 8 s", report != null && Near(report.BenchmarkSeconds, 8f));
            Check("ending twice returns null", analytics.End("success", 1f, "", new List<ReportStep>(), new List<ReportStage>()) == null);
        }

        private static void SettingsChecks()
        {
            var storage = new MemoryStorage();
            var settings = new Settings(storage);

            Check("hints default on", settings.GetBool("hints"));
            Check("tablet size defaults to 1", settings.GetValue("tabletSize") == "1", settings.GetValue("tabletSize"));
            Check("every schema row has a label", settings.LabelFor("hints") == "On", settings.LabelFor("hints"));
            Check("unknown key labels as em dash", settings.LabelFor("nope") == "—", settings.LabelFor("nope"));

            settings.Cycle("hints");
            Check("cycling hints turns them off", !settings.GetBool("hints"));
            Check("label follows the value", settings.LabelFor("hints") == "Off", settings.LabelFor("hints"));

            var reloaded = new Settings(storage);
            Check("settings persist across sessions", !reloaded.GetBool("hints"));

            var tolerant = new Settings(new MemoryStorage("{\"hints\":\"banana\",\"bogus\":true"));
            Check("malformed JSON falls back to defaults", tolerant.GetBool("hints"));

            Check("schema covers sound and volume", Contains(tolerant, "sound") && Contains(tolerant, "volume"));
        }

        private static bool Contains(Settings settings, string key)
        {
            foreach (var def in settings.Schema)
            {
                if (def.Key == key) return true;
            }
            return false;
        }

        // --- test doubles -----------------------------------------------------

        private sealed class MemoryStorage : ISettingsStorage
        {
            private string data;

            public MemoryStorage(string initial = null)
            {
                data = initial;
            }

            public string Load() => data;

            public void Save(string json) => data = json;
        }

        private sealed class FakeInteraction : IInteractionPort
        {
            private readonly FakeTray tray;

            public FakeInteraction(FakeTray tray)
            {
                this.tray = tray;
            }

            public string HeldToolId { get; set; }
            public string ContactZone { get; set; }
            public int TriggerPresses { get; set; }
            public bool BothGripsHeld { get; set; }
            public bool PlaceTool { get; set; }

            public bool IsHeldInContact(string zoneId) => HeldToolId != null && ContactZone == zoneId;

            public void PlaceHeld(string zoneId)
            {
                if (HeldToolId == null) return;
                tray.PlacedToolIds.Add(HeldToolId);
            }

            public void ReturnPlacedTool(string toolId) => tray.PlacedToolIds.Remove(toolId);

            public void Reset()
            {
                HeldToolId = null;
                ContactZone = null;
                TriggerPresses = 0;
                BothGripsHeld = false;
            }
        }

        private sealed class FakeTray : IToolTrayPort
        {
            public readonly HashSet<string> PlacedToolIds = new HashSet<string>();

            public bool IsPlaced(string toolId) => PlacedToolIds.Contains(toolId);

            public bool HintsVisible { get; private set; }

            public string ActiveZone { get; private set; }

            public void SetHintsVisible(bool visible) => HintsVisible = visible;

            public void SetActiveZone(string zoneId) => ActiveZone = zoneId;

            public string LabelForTool(string toolId) => toolId;
        }

        private sealed class FakePanel : IScenarioPanelPort
        {
            public ScenarioViewModel Last;
            public SimulationMode IdleMode = SimulationMode.Menu;

            public void UpdateView(ScenarioViewModel model) => Last = model;

            public void ShowIdle(SimulationMode mode) => IdleMode = mode;
        }

        private sealed class FakeHighlights : IHighlightsPort
        {
            public int Shows;

            public void Show(string zoneId, string toolId) => Shows += 1;

            public void Clear() { }
        }

        private sealed class FakeBleed : IBleedEffectPort
        {
            public bool Running;

            public void Start() => Running = true;

            public void Stop() => Running = false;
        }

        private sealed class FakeMenu : IMenuPort
        {
            public void SetMode(SimulationMode mode) { }

            public void SetRunning(string scenarioId, string status) { }

            public void Hide() { }

            public void Show() { }
        }

        private sealed class FakeAudio : IProcedureAudioPort
        {
            public void Success() { }

            public void Failure() { }
        }

        private sealed class TestWorld
        {
            public readonly PatientState Patient = new PatientState();
            public readonly FakeTray Tray = new FakeTray();
            public readonly FakeInteraction Interaction;
            public readonly FakePanel Panel = new FakePanel();
            public readonly FakeHighlights Highlights = new FakeHighlights();
            public readonly FakeBleed Bleed = new FakeBleed();
            public readonly FakeMenu Menu = new FakeMenu();
            public readonly FakeAudio Audio = new FakeAudio();
            public readonly SessionAnalytics Analytics = new SessionAnalytics();
            public RunReport LastReport;

            public TestWorld()
            {
                Interaction = new FakeInteraction(Tray);
            }

            public ScenarioSystem CreateScenarioSystem()
            {
                return new ScenarioSystem(
                    Patient,
                    Interaction,
                    Tray,
                    Panel,
                    Highlights,
                    Bleed,
                    Menu,
                    Analytics,
                    new Settings(new MemoryStorage()),
                    Audio,
                    mode => { },
                    completion => LastReport = completion.Report);
            }
        }
    }
}
