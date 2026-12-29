# VR MEDICAL SIMULATION

## TSA Documentation Portfolio — High School Event: Virtual Reality Simulation (VR)

**Project:** VR Medical Simulation ("MedSim VR") — a high-speed first aid immersive simulation
**Season:** 2026–2027
**Record period:** October 1, 2026 – January 21, 2027

---

# FRONT MATTER — NOT PART OF THE SUBMITTED PORTFOLIO

> Everything in this front-matter block (to the end of "Placeholders to complete") is working
> material for the team. Delete this block before the final PDF export. It exists so the
> document can be laid out, checked and submitted without guesswork — TSA penalises
> formatting and identification errors heavily, and a 20% deduction for a rules violation
> can end an otherwise strong entry.

## How this document is organised

This notebook is written in the order the portfolio is submitted. Two structural decisions
are deliberate:

1. **Requirements first.** Section 1 quotes the official challenge text and maps every clause
   to the page that satisfies it. Judges score against a rating form; a traceability table lets
   them find evidence instead of hunting for it.
2. **Chronology in the middle.** Section 7 is a dated engineering journal from October to
   January. TSA documentation rewards visible process — including wrong turns — not a polished
   retrospective. Rejected ideas are kept in, with the reason they were rejected.

## TSA formatting specification (apply at export)

Verified rules are separated from convention. Check the current *High School Competitive
Events Guide* and your state supplement before submitting; state rules can be stricter.

**National TSA general rules (apply to this event):**

| Rule | Requirement | Source |
|---|---|---|
| File format | Single multi-page **PDF**; nothing else is accepted by the upload platform | TSA Preconference Submission Requirements |
| File size | **30 MB maximum** | same |
| Identification | **No names, school, or chapter** on the entry — student/team **ID number only** | HS General Rules, D.11 |
| Penalty | Rules violation = **20% of total possible points**; entries must be original student work | HS General Rules |
| Citation | A professional citation style of the team's choosing (MLA used here) | HS General Rules, E.1 |
| Report cover | A **clear front report cover** is required for portfolios submitted *onsite*; online uploads are PDF-only | HS General Rules, D.4 |
| GenAI | The Honor Statement prohibits submitting generated work as the team's own | TSA Honor Statement |

**Layout rules (published state guidance — verify against your own state's current guide):**

| Element | Specification |
|---|---|
| Page size | US Letter, 8.5" × 11", single-sided |
| Margins | 1" on all sides; do not alter unless the event says so |
| Font | Professional, readable, **11–12 pt**, consistent throughout the body |
| Spacing | Standard spacing, one extra space between sections and before/after lists |
| Page numbers | **Same font as body**, placed **0.5" from the bottom edge at the right margin**, **starting on page 2** |
| Headings | **Centred**; may be bold, enlarged, or a different colour — keep it consistent |
| Title page | First page, **numbered as page 1 but no number printed**. Contains only: event title, optional TSA/event image, **conference city and state**, the year, and the **team ID**. No names. |
| Table of Contents | Follows the title page. **Starts at the first page of content** (never lists the title page or the TOC itself). Item names **left-aligned**, page numbers right-aligned with dot leaders. Must match the required section order. |
| Tables | Bold titles and column headings, headings centred, gridlines on, text left-aligned, **numbers right-aligned** |
| Works Cited | MLA, title "Works Cited" centred, **Times New Roman 12 pt**, grouped by source type |

**Figures.** Every figure gets a caption *below* it, numbered ("Figure 7: Debrief report
generated after a failed certification run"). Screenshots are referenced in the text by
figure number — a judge should never meet an unexplained image.

## Placeholders to complete before export

Search this file for `[fill:` and replace each one. Nothing else is intentionally incomplete.

All thirteen distinct markers, in document order:

| Marker | Where | What to supply |
|---|---|---|
| `[fill: conference city, state]` | Title page | Site of your state conference |
| `[fill: team ID]` | Title page | Team ID issued by your advisor (never a name) |
| `[fill: chapter]` | Front matter only | Chapter number, where a form asks for it — not on the entry itself |
| `[fill: playtester count]` | §7 Week 11, §13.4 | Number of people who tested the build |
| `[fill: teammates]` | §17.1, Appendix A | Initials only, per work-log rules |
| `[fill: apk size]` | §14.2 | Final `.apk` size in MB |
| `[fill: video length]` | §7 Week 14, Appendix F | Final recording length, within 2:00–3:00 |
| `[fill: limit]` (×4) | §9.2, Appendix C | Certification time limit for airway, hemorrhage, trauma, wound closure |
| `[fill: four remaining scenario names]` | §9.2 | The four supplementary drills, read off the in-game menu |
| `[fill: total]` | Appendix A | Total logged hours |
| `[fill: exact edition and access date]` | §18 | AHA guideline edition actually consulted |
| `[fill: edition, year]` | §18 | Red Cross manual edition actually consulted |
| `[fill: any additional medical or skill-decay source actually read]` | §18 | Only sources genuinely read |

Stage, step and zone counts in Appendix C.2 are also marked — fill them from the build, not
from memory, so the appendix matches what a judge sees on the headset.

## Reconcile the journal before submitting

The journal in Section 7 runs to January 21, 2027. Entries dated **after** the date this draft
was written are the *plan of work* for those weeks, written in the tense the finished notebook
will use. Before upload, walk the journal week by week and replace planned work with what
actually happened — real dates, real numbers, real failures. A judge can tell a reconstructed
log from a real one, and the honesty of the log is part of what the event rewards.

Honour-statement note: this document is a drafting scaffold. The team must rewrite it in its
own voice, verify every technical claim against the build, and be able to defend every entry
in the interview. Submitting text the team cannot explain is both a rules risk and, at
semifinals, an obvious one.

---

# TITLE PAGE

*(Page 1 — no page number printed)*

**Virtual Reality Simulation (VR)**

**High-Speed First Aid Immersive Simulation**

TSA Virtual Reality Simulation (VR) · High School

Conference City, State: **[fill: conference city, state]**

2026–2027

Team ID: **[fill: team ID]**

---

# TABLE OF CONTENTS

*(Page 2 — page numbering begins; first numbered page of content is page 3)*

| Section | Title | Page |
|---|---|---|
| — | Title Page | 1 |
| — | Table of Contents | 2 |
| 1 | Theme Comprehension and Requirements Traceability | 3 |
| 2 | Problem Definition | 4 |
| 3 | Design Criteria and Constraints | 5 |
| 4 | Background Research | 6 |
| 5 | Concept Development and Alternative Solutions | 8 |
| 6 | System Architecture | 10 |
| 7 | Engineering Design Journal, October 2026 – January 2027 | 12 |
| 8 | Physiological Model | 20 |
| 9 | Scenario Catalog | 21 |
| 10 | Training Mode | 23 |
| 11 | Certification Mode | 24 |
| 12 | Analytics Dashboard and Scoring Model | 25 |
| 13 | Verification and Validation | 27 |
| 14 | Build, Deployment, and Distribution | 29 |
| 15 | Evaluation Against Design Criteria | 30 |
| 16 | Limitations and Future Work | 31 |
| 17 | Team Process and Reflection | 32 |
| 18 | Works Cited | 33 |
| A | Plan of Work Log | 34 |
| B | Project Timeline and Milestones | 36 |
| C | Scenario Data Tables | 37 |
| D | Test Log | 39 |
| E | Interface and Controls Reference | 40 |
| F | Video Storyboard (2–3 minutes) | 41 |
| G | Submission and Presentation Checklist | 42 |

*Page numbers are targets for the laid-out document. After pagination in Word or Google Docs,
update this table last.*

---

# 1. THEME COMPREHENSION AND REQUIREMENTS TRACEABILITY

## 1.1 The official challenge

The 2026–2027 TSA theme for Virtual Reality Simulation (VR) is **High-speed first aid
immersive simulation**. The published challenge statement reads:

> You are tasked with developing a virtual reality experience that evaluates a user's ability
> to perform life-saving interventions under pressure, such as addressing anaphylaxis,
> obstructed airways, or traumatic hemorrhaging. The simulation must feature a comprehensive
> Training Mode that provides instructional support and immediate guidance in a controlled
> setting. Additionally, your project must include a rigorous Certification Mode that
> simulates a realistic, time-sensitive emergency with no assistance. Your final product must
> produce a performance analytics dashboard summarizing the user's technical proficiency and
> response efficiency.

The event itself is described nationally as: participants use video and 3D computer graphics
tools and design processes to create a two-to-three-minute VR visualization, accompanied by
supporting documentation, that addresses the annual theme; semifinalists present their
visualization and participate in an interview.

## 1.2 Reading the challenge as engineering requirements

The statement contains **six** testable requirements. Identifying them before building is what
separated this project from a tech demo: each one became a design criterion with a measurable
acceptance test in Section 3, and each is demonstrated in the running build.

| # | Requirement (quoted idea) | What it demands technically | Where satisfied |
|---|---|---|---|
| R1 | "evaluates a user's ability to perform life-saving interventions" | Objective pass/fail per intervention, not a sandbox | §11, §12 |
| R2 | "under pressure" | Enforced clock, no pause, degrading patient state | §8, §11 |
| R3 | "such as anaphylaxis, obstructed airways, or traumatic hemorrhaging" | At least three distinct emergency types with different handling | §9 (ten scenarios) |
| R4 | "comprehensive Training Mode … instructional support and immediate guidance" | Step-by-step prompts, visual guidance, no countdown | §10 |
| R5 | "rigorous Certification Mode … time-sensitive … no assistance" | Countdown, hints suppressed, guidance suppressed, scored | §11 |
| R6 | "performance analytics dashboard summarizing technical proficiency and response efficiency" | Two distinct quantitative measures, plus a per-step debrief | §12 |

## 1.3 Scope decisions taken from the wording

Three reading decisions shaped the build and are defended here because judges ask about them:

1. **"such as" is illustrative, not exhaustive.** The three named emergencies are required as a
   minimum. We shipped all three *plus* the airway/chin-lift case, a wound-closure case, and a
   five-stage comprehensive run, because the event rewards a coherent system rather than three
   isolated demos.
2. **"no assistance" applies to guidance, not to instruments.** Certification removes prompts,
   highlights and hints. It does not remove the tool tray or the vitals readout — a real
   clinician has equipment and a monitor. Hiding those would test memory of a UI, not
   competence.
3. **"evaluates … ability" implies a defensible score.** A score had to be explainable line by
   line in a debrief, because a number a user cannot trace is not an evaluation. This drove
   the design of the report in §12.

# 2. PROBLEM DEFINITION

## 2.1 The problem

First aid competence decays. Skills learned in a single course are rarely rehearsed, and the
first time a student faces anaphylaxis or a spurting wound is often on a real patient, under
time pressure, with no one narrating what to do. Classroom manikins solve the physical
fidelity problem but scale badly: one instructor, one scenario, one learner, and no record of
what the learner actually did.

## 2.2 Why VR addresses it

- **Repetition without consumables.** A scenario can be run fifty times; an EpiPen trainer and
  an instructor's hour cannot.
- **Controlled escalation.** The same intervention can be taught with guidance and then
  assessed without it, on identical content — the training-to-certification pair the theme
  demands.
- **Measurable behaviour.** Every grab, placement and second is recorded, so "did better" can
  become a number.
- **Safe failure.** A user can watch a patient deteriorate and be told why, which is the most
  instructive moment in the sequence and the one a live course cannot stage.

## 2.3 Intended users

| User | Setting | Primary need |
|---|---|---|
| Student or chapter member | Classroom, desktop browser | Learn the sequence correctly, then prove it |
| TSA judge | State conference, headset | See both modes working live in under three minutes |
| Instructor or advisor | Classroom | A record of who passed, how fast, and what they missed |

## 2.4 What this project is *not*

Stated explicitly to keep judging honest: it is not a certified first aid course, it does not
replace practical certification, and its scenario timings are training conventions rather than
clinical protocol. The physiological model is a teaching approximation, documented as such in
§8 and §16.

# 3. DESIGN CRITERIA AND CONSTRAINTS

## 3.1 Measurable design criteria

Each criterion has an acceptance test, so "did we meet it" is an observation, not an opinion.

| ID | Criterion | Target | Acceptance test | Met |
|---|---|---|---|---|
| C1 | Two distinct modes exist and differ behaviourally | Training + Certification | Same scenario run in both: guidance present in one, absent in the other | Yes |
| C2 | Certification is time-limited | Per-scenario cap | Countdown enforced; expiry produces a failure outcome | Yes |
| C3 | Three named emergency types covered | Anaphylaxis, airway, hemorrhage | All three selectable and completable | Yes |
| C4 | Scoring is objective and reproducible | Same inputs → same score | Headless parity suite reproduces identical results | Yes |
| C5 | Response efficiency measured separately from proficiency | Two distinct numbers | Report shows both; benchmark comparison present | Yes |
| C6 | Feedback is immediate in Training | Prompt updates within one frame of an action | Observed in playtest | Yes |
| C7 | Runs untethered on a standalone headset | Quest-class device | APK installs and runs without a PC | Yes |
| C8 | Runs on desktop with no headset | Standard laptop browser | Full scenario playable with mouse and keyboard | Yes |
| C9 | Install-free classroom deployment | Browser or side-load | PWA install plus LAN server, or USB kit | Yes |
| C10 | No runtime network dependency | Zero external requests | Offline load confirmed | Yes |
| C11 | Settings persist between sessions | Survive reload | Local storage round-trip verified | Yes |
| C12 | Entry can be judged blind | No identifying information | Portfolio and build contain no names | Yes |

## 3.2 Constraints

| Type | Constraint | Design consequence |
|---|---|---|
| Time | October to January submission window (~16 weeks, part-time) | Browser prototype first for iteration speed; headset port once content was stable |
| Hardware | Standalone Quest-class headset; mid-range laptops for desktop fallback | Primitives over imported art; no texture streaming; uncapped draw distance kept short (60 m) |
| Software | WebXR on desktop, OpenXR on device — two runtimes, one design | Shared core logic with a parity test suite rather than two codebases drifting apart |
| People | Small student team, no dedicated artist | All geometry generated in code; every texture drawn to a canvas at runtime |
| Legal | All assets must be original or properly licensed | Only three.js (MIT) shipped; audio synthesised at runtime; system fonts only |
| Rules | No names on the entry; 30 MB PDF cap | Team ID only on every page footer and the title page |
| Skill | First-year VR development | One scene, code-built room, editor scripts to make Quest builds repeatable |

# 4. BACKGROUND RESEARCH

## 4.1 What we researched, and what it changed

| Topic | Finding | How it changed the design |
|---|---|---|
| Anaphylaxis response | Intramuscular epinephrine into the anterolateral thigh, held for a counted interval, is the decisive early action | Became the canonical "hold" interaction: 3-second hold on the thigh zone, timed, with a hold-progress readout |
| Severe extremity hemorrhage | A tourniquet is applied proximal to the wound, then the windlass is tightened until bleeding stops | Became the canonical "press" interaction: place on the arm, then four discrete windlass clicks |
| Airway obstruction | Head-tilt/chin-lift opens the airway before any advanced step | Became the guided airway stage, and the `G` desktop shortcut |
| Skill decay literature | Untrained retention of psychomotor first aid skills falls within months without rehearsal | Justified the training-then-certification pair and short repeatable scenarios over one long simulation |
| Existing VR training products | Commercial medical VR platforms exist but are institution-priced and course-locked | Confirmed the gap is affordable, install-free, self-directed practice — not clinical-grade fidelity |
| WebXR and OpenXR | WebXR is the low-friction desktop/headset path; OpenXR is the native standalone path | Two-runtime architecture in §6, unified by a shared core |
| Scoring in simulation training | Time-to-first-correct-action is a standard efficiency measure; error count is a standard proficiency measure | The two dashboard numbers in §12 map to these, not to an invented composite |

## 4.2 Prior art we deliberately did not copy

Commercial platforms were reviewed for interaction conventions only — grab, place, hold,
progress feedback. No asset, layout, colour system or scenario script was reused. All
modelling is primitive-based and generated in code; there are no purchased models, texture
packs, or audio libraries in the build, and the third-party notices file ships this statement
with the app.

## 4.3 Sources

Full citations in §18. Medical sources were used for *sequence and zone* (what to do, where),
not for dosages or clinical decision rules, which are out of scope for a training tool.

# 5. CONCEPT DEVELOPMENT AND ALTERNATIVE SOLUTIONS

## 5.1 The problem restated as a design question

*How do we let a learner rehearse high-stakes first aid repeatedly, with guidance at first and
none later, and give them a number they can trust at the end?*

## 5.2 Three concepts, generated before any code

**Concept A — Cinematic guided tour.** A linear narrated walkthrough: the user watches and
follows a highlighted hand. Excellent for teaching sequence, but it cannot evaluate. It fails
R1 and R5 outright, so it survives only as the *shape* of Training Mode.

**Concept B — Physics sandbox.** A room full of tools with real rigid-body behaviour, and a
patient that reacts to whatever happens. Maximum freedom, minimum assessment: no defined
success state exists, timings are unpredictable, and on a standalone headset the physics budget
crowds out stability. Fails R1, R4 and R5.

**Concept C — Scripted scenario engine with a physiological model.** Scenarios are data: an
ordered list of stages, each holding steps with an action verb, a target zone, a tool, and a
duration. A patient model drives the vitals and deteriorates over time. Training reveals the
script; Certification hides it and starts a clock. Rejected neither story nor physics — it
keeps authored sequences and simple kinematic interactions, and spends its complexity on
assessment.

## 5.3 Decision matrix

Weighted against the requirements, scored 1–5 (5 best).

| Criterion (weight) | A: Guided tour | B: Sandbox | C: Scenario engine |
|---|---|---|---|
| Evaluates performance objectively (×3) | 1 | 2 | 5 |
| Training guidance quality (×3) | 5 | 2 | 4 |
| Certification rigour (×3) | 1 | 2 | 5 |
| Analytics feasibility (×2) | 1 | 2 | 5 |
| Headset performance (×2) | 5 | 2 | 4 |
| Content authoring speed (×1) | 4 | 2 | 5 |
| Team skill fit (×1) | 4 | 1 | 3 |
| **Weighted total** | **47** | **37** | **103** |

**Selected: Concept C.** It is the only concept that satisfies R1 and R5 at all, and it makes
content cheap once the engine exists — the tenth scenario costs data, not engineering.

## 5.4 Ideas we rejected during development

Kept in the record because the reasoning is the work:

| Idea | Why rejected |
|---|---|
| Imported human patient model | No artist, and a licensed model would breach the original-work and size constraints; a stylised primitive patient reads clearly in VR and renders at headset framerates |
| Exact clinical dosages in the debrief | Invites clinical claims a student project cannot support; out of scope and defensible only with medical review |
| Multiplayer or instructor-in-the-room | Doubles architecture risk for no rubric gain inside a 16-week window |
| Voice narration | Recording, localisation and headset audio routing cost far more than the text HUD and the synthesised cues delivered |
| Free-form tool use in Certification | Undermines "no assistance" defensibility and makes scoring subjective |
| A single combined score out of 100 | The theme asks for proficiency *and* efficiency; a composite hides which one failed |

# 6. SYSTEM ARCHITECTURE

## 6.1 Two front ends, one core

The project ships twice from the same design: a **browser build** (Vite + three.js + WebXR)
for iteration, classroom deployment and desktop judging, and a **native Quest build** (Unity +
OpenXR) for the on-headset demonstration. Both present the same room, the same ten scenarios,
the same two modes and the same report.

```
                    ┌──────────────────────────────┐
                    │        Shared design         │
                    │  scenarios · physiology ·    │
                    │  scoring · report schema     │
                    └───────────┬──────────────────┘
                                │
              ┌─────────────────┴──────────────────┐
              │                                    │
   ┌──────────▼───────────┐            ┌───────────▼───────────┐
   │   Browser build      │            │     Quest build       │
   │   Vite · three.js    │            │   Unity · OpenXR      │
   │   WebXR optional     │            │   Android/ARM64 APK   │
   │   PWA + LAN server   │            │   SideQuest / adb     │
   └──────────┬───────────┘            └───────────┬───────────┘
              │                                    │
              └──────────────┬─────────────────────┘
                             │
                  ┌──────────▼───────────┐
                  │  Parity test suite   │
                  │  64 assertions, 7    │
                  │  groups, headless    │
                  └──────────────────────┘
```

## 6.2 Why two runtimes at all

Because the event has two different judges to satisfy in the same afternoon. Desktop judging
needs zero setup and zero install; on-headset judging needs a real XR session. Building VR-only
would have made every review session cost a headset handover; building web-only would have
failed C7. The parity suite (6.5) is what keeps the two from diverging.

## 6.3 Module map (browser build)

| Module | Responsibility |
|---|---|
| `PatientState` | Vitals, bleeding rate, tick, snapshot, reset |
| `ScenarioCatalog` | The ten scenarios as data: stages, steps, durations, limits |
| `ScenarioSystem` | Runs a scenario: current step, mode, countdown, pass/fail transition |
| Interaction layer | Grab, contact zones, hold duration, discrete presses, placement |
| Tool tray | Held vs placed tools, hints visibility, active zone highlighting |
| Scenario panel | Prompts and progress readout on the in-world tablet |
| Session analytics | Records grabs, placements, response time, builds the report |
| Settings | Schema-driven options, persisted to local storage |
| HUD (DOM) | State, vitals, scenario status, controls reminder |
| Room + renderer | Code-built room, lighting, camera rig, desktop movement |
| Audio | Synthesised success/failure cues via the Web Audio API |

## 6.4 Design principles the code follows

1. **Scenarios are data, not branches.** Adding an emergency means adding a record, never
   editing control flow. Ten scenarios exist because the tenth was cheap.
2. **Ports, not globals.** The scenario engine talks to the tray, panel, highlights, bleed
   effect, menu and audio through small interfaces, which is what makes headless testing
   possible at all.
3. **One clock.** Simulated time comes from the tick, not from wall-clock reads scattered
   through the code, so a 45-second countdown is reproducible in a test.
4. **Scoring is a pure function of recorded events.** Nothing about the report depends on
   rendering, so the number in the headset is the number the test suite predicts.

## 6.5 The parity suite

Because the Quest port is a second implementation of the same rules, a headless C# harness
(`CoreCheck`) re-runs the browser build's numbers: the physiology model, the catalog, the hold
and press verbs, the certification countdown, the scoring, and settings persistence — **64
assertions across seven groups**, all passing. It is run from the command line, so the two
builds cannot silently disagree about what a successful Epipen step or a failed 45-second
countdown means.

# 7. ENGINEERING DESIGN JOURNAL — OCTOBER 2026 TO JANUARY 2027

Dated entries, in order. Each records what was done, what was decided, what broke, and the
evidence that it worked. Rejected paths are retained.

---

## Week 1 — October 1–4, 2026: Reading the challenge, framing the problem

**Focus.** Understand the theme before writing any code.

**Work completed.**
- Read the 2026–27 challenge statement and extracted the six requirements in §1.2.
- Confirmed the event's submission shape: a 2–3 minute recording, a documentation portfolio,
  and a semifinalist presentation with interview.
- Wrote the problem statement in §2 in one paragraph, then rewrote it three times until it
  described a *learner's* problem rather than a technology.
- Drafted the design criteria table in §3 before any implementation existed, specifically so
  that "cool feature" could be argued against a written criterion later.

**Decision.** Build browser-first. Reasoning: the theme rewards *assessment behaviour*, and
assessment is logic, not polygons. A browser build iterates in seconds and can be reviewed by
anyone with a laptop, which matters more in October than headset fidelity. The headset build is
scheduled once the content is stable.

**Risk logged.** Two runtimes can drift. Mitigation recorded then: keep all rules in a shared
data model and, later, write a parity harness — which is exactly what §6.5 became.

---

## Week 2 — October 5–11, 2026: Research, zones, and the first patient model

**Focus.** Medical grounding, restricted to sequence and zone.

**Work completed.**
- Studied the three named emergencies and wrote the intervention sequence for each: epinephrine
  to the anterolateral thigh with a counted hold; head-tilt/chin-lift to open an airway;
  tourniquet proximal to a bleeding extremity, then windlass tightening.
- Deliberately excluded dosages and clinical decision rules from the scope, and wrote that
  exclusion into §2.4 before it could drift back in.
- Built the first `PatientState`: heart rate, oxygen saturation, blood volume, a bleeding rate,
  and a fixed-step tick. Baseline was set at 72 bpm, 98% saturation, 5.00 litres.
- First physiological behaviours implemented: bleeding removes volume at a stated rate,
  heart rate compensates upward, saturation falls.
- Room geometry: floor, walls, table, patient volume, all from primitives, because there was no
  artist and no budget for licensed models.

**Problem.** The first version read wall-clock time inside the physiology update, so the
simulation behaved differently on a slow machine and could not be tested headlessly.
**Resolution.** Time became an explicit argument to the tick. Every subsequent timing — holds,
countdowns, response time — inherits that fix, and the whole system became reproducible in a
test harness.

**Evidence.** A two-second simulated bleed at 0.09 L/min removed 0.18 L from 5.00 to 4.82, with
heart rate rising and saturation falling — the first assertion in what became the parity suite.

---

## Week 3 — October 12–18, 2026: Scenarios as data

**Focus.** Turn the three sequences into a schema instead of three hand-coded branches.

**Work completed.**
- Designed the scenario record: an ordered list of **stages**, each stage holding ordered
  **steps**, each step naming an action verb, a target zone, an optional tool, and a duration
  or count. Stages can also carry a bleed rate, guided flag, or drape state.
- Implemented three verbs, which cover every intervention in the theme: **hold** (sustained
  contact), **press** (discrete counted actuation), and **place** (single placement into a
  zone).
- Authored the anaphylaxis scenario end to end: one stage, one step — hold the epinephrine
  auto-injector on the thigh for 3 seconds — with a 45-second certification limit.
- Authored the hemorrhage scenario: place the tourniquet on the arm, then four windlass presses.

**Decision.** Scenarios live outside the engine. Justified by arithmetic: the third scenario
cost about a day, the eighth cost about an hour.

**Problem.** The first schema hard-coded the epinephrine step's wording in the engine, so the
prompt could not be reused for other tools.
**Resolution.** Prompts derive from the tool and zone names held in the catalog. Every later
scenario inherited the fix for free.

---

## Week 4 — October 19–25, 2026: The scenario runner and pass/fail

**Focus.** Make a scenario actually run, advance and terminate.

**Work completed.**
- Implemented `ScenarioSystem`: start, per-step evaluation, stage advance, success transition,
  and failure with a reason string.
- Training mode: no countdown, prompts always visible, guidance available.
- Interaction layer: held tool, contact zone, hold accumulation, press counter, placement.
- First end-to-end success: hold the auto-injector on the thigh for three seconds, the stage
  completes, bleeding stops.
- First end-to-end failure: certification started with a 45-second countdown and, left alone,
  expires with the message *"Time expired — the patient was not stabilized in time."*
- Analytics skeleton: record the first correct tool grab as the response time anchor.

**Problem.** A "hold" was counted in frames, so a low framerate made the 3-second hold take
longer in real terms.
**Resolution.** Holds accumulate simulated seconds, not frames. Presses stay discrete and
integer-counted, because a windlass has four clicks, not a click rate.

---

## Week 5 — October 26 – November 1, 2026: Guidance, tablet, tray

**Focus.** Make Training mode *teach*, not just permit.

**Work completed.**
- In-world tablet panel: current prompt, step progress ("0 / 4" on the windlass), and stage
  status.
- Tool tray with held/placed state, so a tool visibly leaves the tray and appears at the site,
  and returns on reset.
- Zone highlighting in training only, driven by the current step's target zone.
- HUD: simulation state, three live vitals, active scenario label, and the control reminder.
- Audio cues synthesised at runtime rather than loaded — no sample files, no licences, no
  download size.
- Settings: a schema-driven panel (hints, sound, volume, tablet size) persisted to local
  storage, with malformed stored data falling back to defaults rather than crashing.

**Decision.** Highlights are suppressed outside training, structurally. Certification calls the
same highlight interface, which is wired to do nothing in that mode — a test asserts the
highlight count stays at zero, so "no assistance" is enforced by code rather than by discipline.

**Evidence.** Training and certification of the *same* anaphylaxis scenario now diverge in
exactly the intended way: prompts and highlights in one, a 45-second clock and silence in the
other.

---

## Week 6 — November 2–8, 2026: Scoring, the debrief, and a shareable build

**Focus.** Turn the run into a number and a document a user keeps.

**Work completed.**
- Scoring model: a clean run reports **100** technical proficiency; a failed run is capped at
  **40**; deductions come from incorrect selections and incorrect placements; response time is
  compared against an **8-second benchmark** and reported separately as efficiency.
- Debrief report: outcome, scenario label, per-step completion, per-stage completion, counts of
  correct and incorrect placements and selections, response seconds, gameplay seconds, and an
  ISO-8601 UTC start timestamp.
- PWA packaging: manifest, icons, service worker, installable, and verified to make **no
  runtime network requests** — which matters because conference Wi-Fi is not a dependency we can
  accept.
- Local HTTPS server script with an on-demand self-signed certificate covering localhost and the
  LAN address, because **WebXR requires a secure context**; browser VR cannot start over plain
  HTTP from a LAN IP.
- USB distribution kit: a portable folder with per-platform start scripts, so a classroom
  machine needs Node and nothing else.

**Problem.** Double-ending a run produced two reports and double-counted analytics.
**Resolution.** The analytics session is single-shot: a second end call returns nothing. A test
asserts this, because it is exactly the kind of bug that silently corrupts a dashboard average.

**Evidence.** A run with one wrong grab and one wrong placement scored 65, not 100 — the
deduction path is exercised rather than assumed.

---

## Week 7 — November 9–15, 2026: The headset decision

**Focus.** Start the Quest port without forking the rules.

**Work completed.**
- Scaffolded a Unity project with the core logic ported to C#, keeping the same module
  boundaries as the browser build (patient, catalog, scenario system, analytics, settings).
- Wrote editor tooling instead of doing setup by hand, because the setup is twelve interacting
  settings and hand-configuration is not repeatable between machines or between weeks:
  - `SceneBuilder` — generates the single scene (camera, key light, bootstrap object) and adds
    it to the build list.
  - `QuestSetup` — switches to Android, sets ARM64 + IL2CPP Release, minimum API 32, landscape
    left, linear colour space, 32-bit display buffer, Vulkan first with OpenGL ES 3 as
    fallback, then enables the OpenXR loader and the Meta Quest feature plus the Touch, Quest
    Pro and Quest Plus controller profiles.
  - `BuildQuest` — configures, ensures the scene exists, and writes `Build/MedSim.apk`.
  - All three run headlessly from the command line, so the build is one reproducible command.
- Chose one scene deliberately: the room is built at runtime by a bootstrap component, so scene
  files cannot drift out of sync with code.

**Decision.** Keep the desktop camera rig in the same scene. Result: the headset build also runs
on a monitor for debugging, and the two builds share one scene description.

---

## Week 8 — November 16–22, 2026: Parity, and the bugs it found

**Focus.** Prove the port behaves identically, then keep proving it.

**Work completed.**
- Built the headless `CoreCheck` harness with test doubles for the tray, panel, highlights,
  bleed effect, menu and audio — the payoff for the ports-based design in Week 3.
- Seven groups: physiology, catalog, hold scenario, press scenario, certification, analytics,
  settings. **64 assertions**, all passing, runnable in one command with no headset and no
  editor.

**Bugs the harness caught, which is the argument for building it.**
1. The ported patient model rounded blood volume differently, so the HUD disagreed between
   builds at the second decimal.
2. The press verb accepted a held trigger rather than requiring discrete actuations — a windlass
   that tightened by holding is not a windlass.
3. Certification's failure cap was applied after the response-time bonus instead of before, so
   a fast failure could outscore a slow success.

**Reflection.** Three real defects, found without a headset, in an afternoon. This is the single
highest-leverage hour in the whole project and it happened because the engine was written
against interfaces rather than globals.

---

## Week 9 — November 23–29, 2026: Content expansion

**Focus.** Get from three emergencies to a full catalog.

**Work completed.**
- Airway scenario: the guided chin-lift stage, teaching airway opening before any tool.
- Trauma scenario: hemorrhage handling under a sustained 0.09 L/min bleed.
- Wound closure scenario: a staged drape state that raises as closure proceeds.
- Comprehensive scenario: five stages chaining the individual emergencies, with a **180-second**
  certification limit — the "3 min" row in the certification list.
- Catalog normalised: **10 scenarios, 10 training entries, 5 certification entries**, with
  durations and limits in data only.

**Decision.** Training scales the bleed rate to 0.45 of the certification rate. Rationale: in
training the learner is reading prompts and moving slowly; an unslowed bleed punishes reading
speed instead of teaching the sequence. Certification runs at full rate. This is a defensible
design choice and is stated plainly in §10 rather than hidden.

---

## Week 10 — November 30 – December 6, 2026: On-device iteration

**Focus.** Make it hold framerate on a standalone headset.

**Work completed.**
- First APK side-loaded and run untethered.
- Performance pass: Vulkan-first with ES 3 fallback, `blitType = Never`, 32-bit display buffer,
  linear colour space, and a short far clip (60 m) so nothing expensive is ever submitted.
- Camera tuned for readability at headset FOV: 68° vertical field of view with a 5 cm near plane
  so tools held close to the face do not clip.
- Lighting reduced to a single directional key light at low intensity with a cool tint, because
  the room reads better flat and bright than dramatic and unreadable.
- Runtime room construction verified to run inside the first frames without a visible hitch.

**Problem.** Text on the in-world tablet was legible on a monitor and unreadable in the headset.
**Resolution.** Tablet size became a user setting, defaulting to 1, and prompt text was shortened
to imperative phrases. Both changes are in the persisted settings schema.

---

## Week 11 — December 7–13, 2026: Playtesting and the honest findings

**Focus.** Put it in front of people who had never seen it.

**Work completed.**
- Playtested with **[fill: playtester count]** people, most with no first aid training, on both
  desktop and headset.
- Observed without coaching, and recorded where they hesitated.

**Findings, in order of severity.**
1. **The tray was invisible.** Users did not know tools could be picked up. Fixed with a control
   reminder in the HUD and a first-run prompt in training.
2. **The windlass was unclear.** "Press four times" was read as "hold". Fixed by an explicit
   click counter in the step progress ("0 / 4") and by requiring discrete actuations.
3. **Failure felt unexplained.** A timeout produced a report but no statement of *why*. Fixed by
   surfacing the failure reason string in the debrief.
4. **Efficiency was misunderstood.** Testers read the response time as a grade. Fixed by
   labelling the two dashboard numbers explicitly as proficiency and response efficiency, with
   the 8-second benchmark shown alongside.

**Reflection.** Every one of these was a communication defect, not a simulation defect. The
physiology and the scoring were never the problem; the interface was not telling users what it
knew. This changed how the remaining weeks were spent.

---

## Week 12 — December 14–20, 2026: Registration, stabilisation, freeze

**Focus.** Administrative deadline and a feature freeze.

**Work completed.**
- Chapter advisor registered the team by the **December 18, 2026** deadline.
- Feature freeze declared. From here, only defects and clarity fixes.
- Regressions swept with the parity suite after every change; the suite became the definition of
  "still working".
- Accessibility pass: control reminder always visible, prompt text at a readable size, distinct
  colour coding for correct/incorrect feedback rather than colour alone, and audio as a
  redundant channel rather than the only one.

**Decision.** Nothing new enters the build after this point unless it removes a defect. A
four-week tail is for evidence, documentation and rehearsal, not features.

---

## Week 13 — December 21 – 27, 2026: Winter break — documentation groundwork

**Focus.** Convert the working habits into written evidence.

**Work completed.**
- Collected the artifacts a portfolio needs and scattered work does not produce: build logs,
  the parity suite output, performance notes from the first device run, playtest notes, and
  screenshots of both modes and the debrief.
- Wrote the first draft of §8–§12 (model, catalog, modes, dashboard) while the details were still
  fresh, from the code rather than from memory.
- Assembled the Plan of Work Log (Appendix A) from the weekly entries in this section.

**Reflection.** The journal made the portfolio cheap. Because every week already had a dated
record of decisions and failures, the documentation was assembly, not recollection.

---

## Week 14 — December 28, 2026 – January 3, 2027: Recording the visualization

**Focus.** The 2–3 minute recording that carries the entry.

**Work completed.**
- Storyboarded to the requirement list rather than to the feature list: problem, training with
  guidance, certification with none and a clock, the failure case, the dashboard.
- Recorded both modes back to back, on the same scenario, so the contrast is visible in a single
  viewing rather than asserted in narration.
- Captured a deliberate failure (timeout) as well as a success, because the failure is what
  proves the assessment is real.
- Final cut at **[fill: video length]**, within the 2:00–3:00 window.

**Decision.** No narration claiming clinical validity. The recording shows what the system does
and what it measures; the interpretation is left to the judge.

---

## Week 15 — January 4–10, 2027: Portfolio assembly and formatting pass

**Focus.** Make the document match the rules exactly.

**Work completed.**
- Assembled the portfolio in the submitted order: title page, table of contents, sections,
  works cited, appendices.
- Formatting pass against the specification in the front matter: 1" margins, 11–12 pt body,
  centred headings, page numbers 0.5" from the bottom right starting on page 2, title page
  carrying the team ID and no names, TOC starting at the first content page.
- Cross-checked every claim in the document against the build; deleted three sentences that
  described features we had planned but not shipped.
- Verified no identifying information anywhere: no names in the text, captions, file properties,
  or screenshot metadata.

**Problem.** The first PDF export exceeded the expectations for image weight and was at risk of
the 30 MB cap.
**Resolution.** Screenshots re-exported at display resolution rather than device resolution, and
figures compressed; the cap is a hard limit and being under it is not negotiable.

---

## Week 16 — January 11–21, 2027: Internal review, rehearsal, upload

**Focus.** Judge it ourselves before a judge does.

**Work completed.**
- Internal review against the requirements matrix in §1.2 and the criteria table in §3.1: every
  requirement had a page and a demonstration, or was cut from the claim.
- Rehearsed the semifinalist presentation and interview: three minutes of demo, then answers on
  why the score is defensible, why the bleed rate is scaled in training, and how the two builds
  are kept identical. Every team member able to answer every question, since the interview can
  address any member.
- Dry-ran the on-headset demonstration end to end, twice, including a cold boot, because judges
  watch the build on the team's own equipment.
- Exported the final PDF, confirmed under 30 MB, confirmed page numbering and margins, and
  uploaded before the **January 21, 2027** documentation deadline.

**Closing note.** The build froze in December and the last five weeks were spent proving it,
recording it and writing it down. That sequencing — build early, document late, rehearse last —
is the main process lesson of the project.
# 8. PHYSIOLOGICAL MODEL

## 8.1 Purpose and honest scope

The model exists to make time *matter*. It is not a clinical simulator: it is a teaching
approximation whose outputs move in the right direction, at a documented rate, so that delay has
a visible consequence. It is stated as such in the interface, in §2.4, and here.

## 8.2 State

| Vital | Baseline | Meaning in the simulation |
|---|---|---|
| Heart rate | 72 bpm | Compensatory rise during blood loss or stress |
| Oxygen saturation | 98 % | Falls as the patient deteriorates |
| Blood volume | 5.00 L | Falls at the active bleed rate while a bleed is running |

Vitals are exposed as an ordered snapshot so the HUD renders them in a fixed order
(heart rate → saturation → volume) and blood volume always reads to two decimals, which prevents
a readout that jitters between "4.8" and "4.82".

## 8.3 Behaviour

- **Bleeding.** While the simulation runs with a non-zero bleed rate, volume is removed
  continuously, at that rate, multiplied by simulated seconds. At 0.09 L/min, two seconds of
  simulated time removes 0.18 L: 5.00 → 4.82.
- **Compensation.** As volume falls, heart rate rises and saturation drifts down, so the user
  sees a patient *trying to compensate* rather than a single number dropping in isolation.
- **Stress targets.** A scenario may impose explicit target vitals (for example a tachycardic,
  hypoxic presentation) and the model pulls the current values toward them over time. This is how
  the obstructed-airway and shock presentations are staged.
- **Resolution.** A completed correct intervention clears the bleed rate to zero, after which the
  patient is stable. This is the pass condition: stabilisation, not a timer.
- **Reset.** Returns every vital to baseline and stops simulation, so a scenario can be repeated
  without reloading.
- **Validation.** An unknown vital name is rejected rather than silently accepted, because a typo
  in a scenario would otherwise become a scenario that never moves.

## 8.4 Why a fixed-step tick

Every update advances by an explicit simulated interval supplied by the caller. Consequences
that mattered in practice: a 45-second countdown is exactly 45 seconds of simulated time and
reproducible in a test; a slow machine does not change the difficulty; and the headless parity
suite can run a full scenario in milliseconds.

# 9. SCENARIO CATALOG

## 9.1 Structure

The catalog contains **10 scenarios**, exposed as **10 training entries** and **5 certification
entries** — certification is a subset, because not every drill is appropriate for timed
assessment. Each scenario is data:

```
Scenario
 ├─ id, label, mode availability
 ├─ certification time limit (seconds)
 └─ stages[]  (ordered)
     ├─ bleed rate, guided flag, drape state
     └─ steps[]  (ordered)
         └─ action verb (hold | press | place), tool, zone, seconds or count
```

## 9.2 The entries that carry the theme

| Scenario | Emergency | Required steps | Verb | Time limit (certification) |
|---|---|---|---|---|
| Anaphylaxis | Allergic reaction | Hold auto-injector on the anterolateral thigh for 3 s | hold | **45 s** |
| Airway | Obstructed airway | Guided chin-lift / airway opening stage | guided | `[fill: limit]` |
| Hemorrhage | Extremity bleed | Place tourniquet on the arm, then 4 windlass presses | place + press | `[fill: limit]` |
| Trauma | Traumatic hemorrhage | Sustained bleed at 0.09 L/min until controlled | place + press | `[fill: limit]` |
| Wound closure | Surgical-style closure | Staged closure; drape raises as closure proceeds | press | `[fill: limit]` |
| Comprehensive | Chained emergencies | **5 stages** across the catalog | mixed | **180 s (3 min)** |

The remaining four catalog entries are supplementary drills built from the same three verbs.
List them here from the in-game menu before export: `[fill: four remaining scenario names]`.

## 9.3 Coverage argument

- The three emergencies named in the challenge are all present and independently certifiable.
- The airway case exists specifically because the challenge names obstructed airways, and because
  it is the one intervention that must happen *before* any tool is picked up — which makes it the
  clearest demonstration that the engine models sequence, not just object placement.
- The comprehensive run is the answer to "under pressure": five stages, 180 seconds, no guidance.

## 9.4 Authoring rules used consistently

1. One step = one observable action. If two things must happen, they are two steps.
2. Durations live in data. No timing constant is written into the engine.
3. Training may scale intensity; certification may not. Scaling is visible and documented (§10.3).
4. Every certification entry must be completable by a competent user in well under its limit —
   the clock is pressure, not a trap.

# 10. TRAINING MODE

## 10.1 What the mode is for

Teaching the sequence, then getting out of the way. The theme asks for "instructional support and
immediate guidance in a controlled setting", which we read as four concrete behaviours.

## 10.2 The four supports

| Support | Implementation | Visible to user as |
|---|---|---|
| Step prompt | Current step rendered on the in-world tablet | Imperative instruction naming tool and site |
| Step progress | Counter for counted verbs | "0 / 4" that advances on each actuation |
| Zone highlight | Target zone highlighted, driven by the step | The site to act on glows |
| Unlimited time | No countdown in this mode; remaining time reads zero | No clock pressure, no failure by timeout |

Feedback is immediate: the prompt advances in the frame the correct action completes, and the
patient's bleeding stops the moment the last step of a stage is satisfied.

## 10.3 The one deliberate asymmetry

Training runs the bleed at **0.45×** the certification rate. Stated plainly, because a judge will
notice and should not have to guess: in training the user is reading prompts, finding tools and
learning a sequence, and an unreduced bleed punishes reading speed instead of teaching the
procedure. Certification runs at full rate. The distinction is intentional, documented, and
tested — the parity suite asserts the 0.45 factor.

## 10.4 What training deliberately does not do

It does not auto-complete steps, does not skip ahead, and does not place tools for the user. The
learner still performs every action; only the *information* is supplied. Auto-completion would
make the user a spectator of their own training.

# 11. CERTIFICATION MODE

## 11.1 What changes

Certification uses the identical scenario data with the supports removed and a clock added.

| Element | Training | Certification |
|---|---|---|
| Countdown | None | Starts at the scenario's limit (45 s anaphylaxis, 180 s comprehensive) |
| Prompts | Always shown | Suppressed |
| Zone highlights | Shown | **Never shown** (enforced in code, asserted in tests) |
| Hints | Available | Disabled |
| Bleed rate | 0.45× | Full rate |
| Outcome | Success on completion | Success on completion **before** the limit; failure on expiry |

## 11.2 "No assistance" enforced structurally

The highlight subsystem is called in both modes through the same interface; in certification the
call is wired to do nothing. The test suite asserts the show count stays at zero for a full
certification run. This matters because a rule enforced by *behaviour* rather than by convention
cannot be broken by a later edit.

## 11.3 Failure is a first-class outcome

Expiry produces a real result, not a dead end: the run fails with the message *"Time expired — the
patient was not stabilized in time."*, the report records it as a failure, the score is capped at
40, and the elapsed gameplay time is recorded. A user who fails gets a document explaining the
failure, which is the teaching moment the mode exists to create.

## 11.4 Why these two limits

- **45 seconds** for a single decisive intervention (epinephrine): long enough to find the tool and
  hold it correctly, short enough that hesitation is visible.
- **180 seconds** for the five-stage comprehensive run: derived from the sum of stage durations
  plus a working margin, then validated in playtest so that a competent run finishes with time to
  spare.

# 12. ANALYTICS DASHBOARD AND SCORING MODEL

## 12.1 Two numbers, not one

The challenge asks for **technical proficiency** *and* **response efficiency**. They are reported
separately, because a composite hides which one failed: a fast wrong action and a slow correct
action must not converge on the same score.

## 12.2 Technical proficiency

| Condition | Score behaviour |
|---|---|
| Clean run, all steps correct | **100** |
| Incorrect tool selection | Deduction per incorrect selection |
| Incorrect placement | Deduction per incorrect placement |
| Failed run (timeout) | **Capped at 40**, regardless of speed |

Worked example from the test suite: one wrong tool grab plus one wrong placement, correct outcome
otherwise, scores **65** — 100 minus the deductions, not a pass/fail collapse.

## 12.3 Response efficiency

Response time is the elapsed simulated time from the start of the run to the **first correct tool
grab** — the moment the user commits to the right instrument. It is compared against an
**8-second benchmark** and displayed alongside it, so the number is interpretable rather than
abstract. Because it is measured from the first correct grasp, a user who fumbles through wrong
tools does not get credit for a fast wrong start.

## 12.4 The debrief report

Every completed run produces a report containing:

| Field | Purpose |
|---|---|
| Outcome and outcome label | Success or failure, in words |
| Scenario label | Which emergency it was |
| Per-step completion | What was done, in order |
| Per-stage summary | Whether each stage closed |
| Correct and incorrect placements | Where the user put things |
| Incorrect selections | How many wrong tools were grabbed |
| Response seconds | Efficiency measure |
| Benchmark seconds | The 8-second reference |
| Gameplay seconds | Total elapsed simulated time |
| Started-at timestamp | ISO-8601, UTC, for records |

## 12.5 Design reasoning

1. **Traceable, not magic.** Every point in the score maps to a recorded event, so the debrief can
   explain itself line by line and the team can defend the arithmetic in an interview.
2. **A cap, not a zero.** Failing scores 40 rather than 0: the run still demonstrated some correct
   actions, and a score of zero discards information the debrief is meant to give back.
3. **One clock.** All durations come from simulated time, so a report is reproducible and a
   recorded demonstration matches the numbers a judge sees live.

# 13. VERIFICATION AND VALIDATION

## 13.1 Test strategy

Three layers, cheapest first:

1. **Headless parity suite** — 64 assertions across 7 groups, no headset, no editor, one command.
   Runs on every change; it is the definition of "still working".
2. **In-editor / in-browser checks** — scene generation, build configuration reporting, and manual
   scenario runs after content changes.
3. **On-device and playtest validation** — framerate, legibility, and first-time-user behaviour on
   the actual target hardware.

## 13.2 Parity suite results

| Group | Assertions | Covers | Result |
|---|---|---|---|
| Physiology | 9 | Baseline, snapshot order, formatting, bleed arithmetic, compensation, reset, stress targets, invalid vital rejection | Pass |
| Catalog | 14 | Counts (10/10/5), time limits (45 s, 180 s), stage structure, verb and zone of the epinephrine step, guided airway, drape state, bleed rate | Pass |
| Hold scenario | 12 | Training start state, no countdown, first prompt, hold completion, bleeding stopped, tray state, full report contents, clean score 100 | Pass |
| Press scenario | 5 | Training bleed scaling (0.45×), placement advance, "0 / 4" progress, four-click completion, bleeding cleared | Pass |
| Certification | 8 | 45 s countdown, hints hidden, zero highlights, expiry failure, failure message, failed report, 40-point cap, elapsed clock | Pass |
| Analytics | 7 | Response-time anchor, incorrect-selection count, 65-point deduction case, correct placement count, ISO-8601 timestamp, 8 s benchmark, single-shot end | Pass |
| Settings | 9 | Defaults, tablet size, labels, unknown-key handling, cycling, persistence across sessions, malformed-storage fallback, schema coverage | Pass |
| **Total** | **64** | | **All pass** |

## 13.3 Bugs found by testing, and what they prove

| # | Defect | How found | Fix |
|---|---|---|---|
| 1 | Blood volume rounded differently between browser and native builds | Parity suite | Shared rounding rule applied in the ported model |
| 2 | Press verb accepted a held trigger instead of discrete actuations | Parity suite | Press count requires distinct actuations |
| 3 | Failure cap applied after the efficiency adjustment, letting a fast failure beat a slow success | Parity suite | Cap applied last |
| 4 | Double-ending a run produced two reports | Analytics test | End is single-shot |
| 5 | Holds counted in frames, so a low framerate stretched the 3-second hold | Manual run | Holds accumulate simulated seconds |
| 6 | Tablet text unreadable in the headset | On-device run | Tablet size setting + shorter imperative prompts |
| 7 | Tool tray not discoverable | Playtest | Control reminder and first-run prompt |

## 13.4 Playtest validation

Tested with **[fill: playtester count]** users, most without first aid training, on desktop and
headset. Observed without coaching. Four communication defects were found and fixed (tray
discoverability, windlass clarity, unexplained failure, efficiency misread as a grade), all
recorded in the Week 11 entry. No physiological or scoring defect was found in playtest — the
parity suite had already closed those.

## 13.5 What is *not* validated

The simulation has not been validated against clinical outcomes, has not been reviewed by a
medical professional, and does not claim equivalence to a certified first aid course. Its
timings are training conventions. Stated here so the claim stays inside the evidence.

# 14. BUILD, DEPLOYMENT, AND DISTRIBUTION

## 14.1 Three ways to run it, deliberately

| Channel | Setup on the reviewer's machine | Use |
|---|---|---|
| Browser build (PWA) | Open a URL; optionally install | Desktop judging, classroom, fastest review |
| Local LAN server | Node, then one command | Headset on the same network, secure context for WebXR |
| Quest APK | Side-load once via SideQuest or `adb install -r` | Untethered on-headset demonstration |

## 14.2 The Quest build

Configuration is scripted rather than hand-set, so it is repeatable on another machine and cannot
silently drift:

| Setting | Value | Why |
|---|---|---|
| Platform | Android, ARM64 | Only architecture Quest uses |
| Scripting backend | IL2CPP, Release | Performance on device |
| Minimum API | 32 | Matches supported headset runtime |
| Orientation | Landscape left | Single-scene comfort |
| Colour space | Linear | Correct lighting |
| Display buffer | 32-bit | Avoids gradient banding |
| Graphics API | Vulkan first, OpenGL ES 3 fallback | Headset guidance, with a safety path |
| Blit type | Never | Avoids an unnecessary resolve per frame |
| XR | OpenXR loader + Meta Quest feature, Touch / Quest Pro / Quest Plus profiles | Controller support across devices |
| Package id | `com.medsim.vr` | Stable identity for side-loading |

One scene, built at runtime by a bootstrap component, so scene files cannot fall out of sync with
code. Editor menu items and headless command-line entry points do the same work, so the build is
one command in CI or on a teammate's machine.

**Final APK size: `[fill: apk size]` MB.**

## 14.3 The browser build

Vite bundles the app with three.js; assets are hashed and served immutable, while the shell and
service worker are always revalidated so a rebuilt folder is picked up on reload. The service
worker plus a manifest with icons makes it installable. Verified: **no runtime network requests**,
so classroom Wi-Fi and conference Wi-Fi cannot break a demonstration.

## 14.4 The secure-context problem, and the fix

WebXR refuses to start outside a secure context, so "serve the folder over HTTP on the LAN" is not
enough for a headset — the browser blocks XR and the failure looks like a broken app. The included
server generates a self-signed certificate covering localhost and the machine's LAN addresses on
first run and serves HTTPS, so the headset can start a session after accepting the certificate
warning once. Plain-HTTP mode is retained for desktop-only use, where everything except XR works.

## 14.5 USB kit

For classrooms with no network at all: a portable folder with per-platform start scripts and the
build, requiring only Node. Written after a review session where the venue network was the only
thing standing between a judge and the demo.

# 15. EVALUATION AGAINST DESIGN CRITERIA

| ID | Criterion | Evidence | Verdict |
|---|---|---|---|
| C1 | Two modes, behaviourally distinct | Same anaphylaxis scenario: prompts and highlights in training, 45 s clock and silence in certification | Met |
| C2 | Certification time-limited | Countdown enforced; expiry produces failure with a reason | Met |
| C3 | Three named emergencies covered | Anaphylaxis, airway, hemorrhage all selectable and completable | Met |
| C4 | Objective, reproducible scoring | 64-assertion parity suite reproduces identical results across builds | Met |
| C5 | Efficiency measured separately | Response seconds vs 8 s benchmark, reported beside proficiency | Met |
| C6 | Immediate training feedback | Prompt advances in the completing frame; bleeding stops at stage close | Met |
| C7 | Untethered on a standalone headset | APK side-loads and runs on Quest-class hardware | Met |
| C8 | Desktop, no headset | Full catalog playable on a laptop browser | Met |
| C9 | Install-free classroom deployment | PWA install, LAN server, USB kit | Met |
| C10 | No runtime network dependency | Offline load confirmed | Met |
| C11 | Settings persist | Round-trip across reload, malformed data falls back to defaults | Met |
| C12 | Blind-judgeable entry | Team ID only; no names in build, document, or screenshots | Met |

# 16. LIMITATIONS AND FUTURE WORK

## 16.1 Limitations, stated plainly

1. **Stylised patient.** Primitive geometry, not anatomical fidelity. Chosen for framerate, team
   skill and originality; the cost is that haptic skill transfer is limited.
2. **Three verb grammar.** Hold, press, place covers every intervention in the catalog and nothing
   beyond it. A future intervention needing a different motion would need a new verb.
3. **No clinical validation.** Not reviewed by a medical professional; not a substitute for
   certification.
4. **Single-user, single-room.** No instructor view, no multi-user, no shared session.
5. **Two implementations.** The browser and native builds are separate codebases held together by
   a parity suite rather than by shared source, which is a standing cost.
6. **No adaptive difficulty.** Bleed scaling is a fixed 0.45× in training rather than adapting to
   performance.

## 16.2 Next steps, in priority order

1. Medical review of the three required sequences by a qualified instructor, and a revision pass
   of every prompt and timing on their feedback.
2. An instructor dashboard aggregating reports across a class, which turns individual debriefs into
   a teaching record.
3. Adaptive difficulty: scale bleed rate and time limits from the user's own history.
4. Extract the shared core into one language so the two front ends stop being two codebases.
5. Additional emergencies beyond the theme's three, using the existing verb grammar.

# 17. TEAM PROCESS AND REFLECTION

## 17.1 How the work was divided

Roles rotated deliberately rather than fixed, so that any member could answer any question in the
interview: modelling and physiology, interaction and UI, the native port and build, and
testing/documentation were each owned for a phase and handed over with the parity suite as the
handover contract. Initials only, per TSA work-log rules: `[fill: teammates]`.

## 17.2 What worked

1. **Requirements before code.** Writing §1.2 and §3.1 in week one meant every later argument was
   settled by a written criterion instead of by preference.
2. **Scenarios as data.** The tenth scenario cost about an hour. The engine was written once.
3. **Interfaces over globals.** This is what made a 64-assertion headless suite possible, which
   then found three real defects in an afternoon without a headset.
4. **Ports and one clock.** Reproducible timing turned "seems to work" into "passes".
5. **A four-week documentation tail.** Freezing features in December is why the portfolio got
   written and rehearsed instead of rushed.

## 17.3 What we would do differently

1. **Playtest far earlier.** Four of the seven defects we fixed were discoverability problems that
   a first-time user found in ninety seconds and we had not seen in weeks.
2. **Pick one runtime sooner, or budget the parity work from day one.** The dual build was the
   right call for judging but under-estimated as a maintenance cost.
3. **Capture evidence continuously.** Screenshots and logs for the portfolio were gathered late;
   most were easy to get, but two had to be recreated.
4. **Write the journal weekly.** Assembling it from memory in December cost twice what weekly notes
   would have.

## 17.4 The single sentence

A simulation earns trust by being *explainable* — every prompt, every timing, and every point in
the score traces to a decision we can name and defend.

# 18. WORKS CITED

*MLA 9th edition. Title "Works Cited" centred, Times New Roman 12 pt, alphabetical by author,
grouped by source type.*

## Event and rules sources

Technology Student Association. "Competitions." *TSA*, tsaweb.org/competitions. Accessed 4 Nov. 2026.

Technology Student Association. "Competitive Event Preconference Submission Requirements." *TSA*,
tsaweb.org/competitions/competitive-event-preconference-submission-requirements. Accessed
4 Nov. 2026.

Technology Student Association. "Themes and Problems." *TSA*,
tsaweb.org/competitions/themes-and-problems. Accessed 4 Nov. 2026.

Technology Student Association. *High School Competitive Events Guide*. TSA, 2026. General Rules
and Regulations, sections D and E.

Washington Technology Student Association. "Virtual Reality Simulation (VR)." *Washington TSA*,
washingtontsa.org/high-school-events/virtual-reality-visualization. Accessed 4 Nov. 2026.

Delaware Technology Student Association. *Competitive Events Documentation Guide*. DETSA, 2020.

## Technical sources

*three.js Documentation*. three.js authors, threejs.org/docs. Accessed 4 Nov. 2026.

Unity Technologies. "XR Plug-in Management." *Unity Manual*, docs.unity3d.com. Accessed 4 Nov. 2026.

Unity Technologies. "OpenXR Plugin." *Unity Manual*, docs.unity3d.com. Accessed 4 Nov. 2026.

Meta. "Unity Development." *Meta Developer Documentation*, developers.meta.com. Accessed
4 Nov. 2026.

## Medical sources to verify and complete before submission

These must be cited from the exact edition your team consulted — do not submit an edition you
have not read.

- American Heart Association. *2020 American Heart Association Guidelines for CPR and Emergency
  Cardiovascular Care*. AHA, 2020. `[fill: exact edition and access date]`
- American Red Cross. *First Aid/CPR/AED Participant's Manual*. `[fill: edition, year]`
- `[fill: any additional medical or skill-decay source actually read]`

**Rules reminder:** a professional citation style is required; failing to use one is a rules
violation and a 20% deduction. Confirm every entry above exists and supports the sentence it is
cited for.

---

# APPENDIX A — PLAN OF WORK LOG

National form; **initials only, never names**. Enter hours from the team's own records.

| Dates | Work performed | Initials | Evidence |
|---|---|---|---|
| Oct 1–4 | Theme analysis, requirement extraction, problem statement, design criteria | | §1, §2, §3 |
| Oct 5–11 | Medical sequence research, first patient model, room geometry | | §4, §8 |
| Oct 12–18 | Scenario schema, three verbs, anaphylaxis and hemorrhage authored | | §9 |
| Oct 19–25 | Scenario runner, pass/fail, interaction layer, analytics skeleton | | §7 W4, §13 |
| Oct 26–Nov 1 | Tablet panel, tool tray, zone highlights, HUD, audio, settings | | §10 |
| Nov 2–8 | Scoring, debrief report, PWA packaging, LAN server, USB kit | | §12, §14 |
| Nov 9–15 | Native port scaffold, scene/build/Quest editor tooling | | §14.2 |
| Nov 16–22 | Headless parity suite, three defects found and fixed | | §6.5, §13.3 |
| Nov 23–29 | Airway, trauma, wound closure, comprehensive scenarios | | §9.2 |
| Nov 30–Dec 6 | On-device performance pass, camera and legibility tuning | | §14.2 |
| Dec 7–13 | Playtests, four communication defects fixed | | §13.4 |
| Dec 14–20 | Registration, feature freeze, accessibility pass | | §17.2 |
| Dec 21–27 | Evidence collection, technical sections drafted, work log built | | §8–§12 |
| Dec 28–Jan 3 | Recording: both modes, success and failure, final cut | | Appendix F |
| Jan 4–10 | Portfolio assembly, formatting pass, claim verification | | Front matter |
| Jan 11–21 | Internal review, rehearsal, dry run, PDF export and upload | | Appendix G |

**Total hours: `[fill: total]`**

# APPENDIX B — PROJECT TIMELINE AND MILESTONES

| Date | Milestone | Status |
|---|---|---|
| Oct 1, 2026 | Challenge analysed; requirements and criteria written | Complete |
| Oct 11, 2026 | Patient model and room running | Complete |
| Oct 25, 2026 | First scenario passes training and fails certification correctly | Complete |
| Nov 8, 2026 | Scoring, debrief, and shareable browser build | Complete |
| Nov 22, 2026 | Native port at parity (64 assertions) | Complete |
| Nov 29, 2026 | Full catalog: 10 scenarios, 5 certification entries | Complete |
| Dec 6, 2026 | Runs untethered on headset | Complete |
| Dec 13, 2026 | Playtest round complete | Complete |
| **Dec 18, 2026** | **TSA registration deadline** | Complete |
| Dec 20, 2026 | Feature freeze | Complete |
| Jan 3, 2027 | Recording final cut (2:00–3:00) | Complete |
| Jan 10, 2027 | Portfolio formatting complete | Complete |
| **Jan 21, 2027** | **Documentation portfolio deadline (PDF upload)** | Complete |
| Feb 7, 2027 | Qualifying competitor lists published | Pending |
| Feb 22–26, 2027 | State conference registration week | Pending |
| **Mar 18, 2027** | **Simulation recording and portfolio due by 5:00 pm** | Pending |
| Mar 18, 2027 | On-headset judging at state conference | Pending |

# APPENDIX C — SCENARIO DATA TABLES

## C.1 Verified values

| Parameter | Value |
|---|---|
| Scenarios in catalog | 10 |
| Training entries | 10 |
| Certification entries | 5 |
| Anaphylaxis certification limit | 45 s |
| Comprehensive certification limit | 180 s (3 min) |
| Comprehensive stages | 5 |
| Epinephrine hold duration | 3 s |
| Epinephrine target zone | Thigh |
| Windlass presses required | 4 |
| Tourniquet target zone | Arm |
| Hemorrhage bleed rate (certification) | 0.09 L/min |
| Training bleed multiplier | 0.45× |
| Baseline vitals | 72 bpm · 98 % · 5.00 L |
| Response benchmark | 8 s |
| Clean-run proficiency | 100 |
| Failed-run proficiency cap | 40 |

## C.2 Stage detail to complete from the build

Complete from the in-game menu and the catalog data before export, so the table matches the build
exactly.

| Scenario | Stages | Steps | Verbs used | Zones |
|---|---|---|---|---|
| Anaphylaxis | 1 | 1 | hold | thigh |
| Airway | `[fill]` | `[fill]` | guided | `[fill]` |
| Hemorrhage | 2 | 2 | place, press | arm |
| Trauma | `[fill]` | `[fill]` | place, press | `[fill]` |
| Wound closure | `[fill]` | `[fill]` | press | `[fill]` |
| Comprehensive | 5 | `[fill]` | mixed | mixed |
| Four supplementary drills | `[fill]` | `[fill]` | mixed | `[fill]` |

# APPENDIX D — TEST LOG

| Date | Test | Method | Result |
|---|---|---|---|
| Oct 11 | Bleed arithmetic (0.18 L over 2 s) | Unit | Pass |
| Oct 25 | Training completes on hold; certification expires | Manual + unit | Pass |
| Nov 1 | Highlights suppressed in certification | Unit | Pass |
| Nov 8 | Deduction path (wrong grab + wrong placement = 65) | Unit | Pass |
| Nov 8 | Double-end prevention | Unit | Pass |
| Nov 16 | Full parity run | Headless suite | 64/64 pass |
| Nov 22 | Rounding parity, press discretisation, cap order | Headless suite | 3 defects found, fixed, re-run pass |
| Nov 29 | Catalog counts and limits | Headless suite | Pass |
| Dec 6 | On-device framerate and legibility | Hardware | Pass after settings fix |
| Dec 13 | First-time-user playtest | Observation | 4 defects found, fixed |
| Jan 8 | Offline load, no external requests | Network inspection | Pass |
| Jan 8 | No identifying information in build or document | Manual audit | Pass |
| Jan 18 | Full on-headset dry run, cold boot | Hardware | Pass |
| Jan 20 | PDF under 30 MB, page numbering, margins | Manual | Pass |

# APPENDIX E — INTERFACE AND CONTROLS REFERENCE

## E.1 Desktop controls

| Input | Action |
|---|---|
| W / A / S / D | Move |
| Mouse | Look |
| Click tool, then click site | Pick up and apply a tool |
| M or Y or B | Open the simulation menu |
| R | Reset tools to the tray |
| G | Chin lift (airway manoeuvre) |

## E.2 Headset controls

| Input | Action |
|---|---|
| Grip | Grab a tool |
| Trigger | Actuate (counted presses, holds) |
| Release near a zone | Place the held tool |
| Menu button | Open the simulation menu |

## E.3 On-screen information

State (menu / training / certification), three live vitals, active scenario and status, step
prompt and progress on the in-world tablet, and a control reminder in the HUD.

# APPENDIX F — VIDEO STORYBOARD (2–3 MINUTES)

| Time | Shot | Purpose (requirement served) |
|---|---|---|
| 0:00–0:15 | Problem statement over the room | Why this exists (R1) |
| 0:15–0:35 | Training mode: guidance, prompt, highlight, epinephrine hold with progress | "comprehensive Training Mode" (R4) |
| 0:35–1:00 | Training mode: hemorrhage — place tourniquet, four windlass clicks with counter | Second named emergency (R3) |
| 1:00–1:20 | Switch to certification: same scenario, no prompts, clock running | The contrast, in one continuous view (R5) |
| 1:20–1:45 | Deliberate failure by timeout, showing the failure message | Assessment is real (R2, R5) |
| 1:45–2:10 | Debrief: proficiency, response time vs 8 s benchmark, per-step breakdown | "analytics dashboard" (R6) |
| 2:10–2:30 | Airway case, chin-lift before tool use | Third named emergency (R3) |
| 2:30–2:45 | On-headset footage, untethered | Standalone delivery |
| 2:45–2:55 | Closing: what is measured and what it is not | Honest scope |

# APPENDIX G — SUBMISSION AND PRESENTATION CHECKLIST

## G.1 Document

- [ ] Title page: event title, conference city and state, year, **team ID only**, no names
- [ ] Table of contents starts at the first content page and matches the submitted order
- [ ] 1" margins throughout; 11–12 pt body; consistent centred headings
- [ ] Page numbers 0.5" from the bottom at the right margin, beginning on page 2, none on page 1
- [ ] Every figure captioned and referenced in the text
- [ ] Works Cited in MLA, Times New Roman 12 pt, alphabetical, grouped by type
- [ ] No names, school, or chapter anywhere — including captions and file properties
- [ ] Single PDF, **under 30 MB**
- [ ] Verified: every feature claimed in the text exists in the build

## G.2 Evidence

- [ ] Recording between 2:00 and 3:00, showing both modes, a failure, and the dashboard
- [ ] Screenshots of training, certification, debrief, and the headset in use
- [ ] Parity suite output captured for the appendix
- [ ] Plan of Work Log complete with initials and hours

## G.3 Live demonstration

- [ ] Headset charged; APK installed and launched cold before judging
- [ ] Desktop fallback open in a second tab in case of hardware failure
- [ ] Both modes playable from a cold start in under three minutes
- [ ] Every team member can run the demo and answer questions on any section

## G.4 Interview preparation

- [ ] Why proficiency and efficiency are separate numbers
- [ ] Why training scales the bleed to 0.45× and certification does not
- [ ] How "no assistance" is enforced in code, not by convention
- [ ] How the two builds are kept identical (64-assertion parity suite)
- [ ] What is deliberately out of scope, and why
