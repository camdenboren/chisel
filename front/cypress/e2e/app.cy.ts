// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

import { createMesocycleFromDraft } from "../../src/util/progression.ts";
import type { CreateMesocycleRequest, State } from "../../src/util/types.ts";

const unique = () => `${Date.now()}-${Math.floor(Math.random() * 100000)}`;

function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}

function getBootstrap(token: string) {
  return cy.request({
    url: "/api/app/bootstrap",
    headers: auth(token),
  });
}

function putState(token: string, state: State) {
  return cy.request({
    method: "PUT",
    url: "/api/app/state",
    headers: auth(token),
    body: state,
  });
}

function seedMeso(token: string, req: CreateMesocycleRequest) {
  return getBootstrap(token).then((res) => {
    const { state, library } = res.body as {
      state: State;
      library: Parameters<typeof createMesocycleFromDraft>[2];
    };
    const mesocycle = createMesocycleFromDraft(req, state, library);
    return putState(token, {
      ...state,
      mesocycles: [mesocycle, ...state.mesocycles],
    });
  });
}

function createMesoViaApi(token: string, name = "E2E Meso") {
  return seedMeso(token, {
    name,
    goal: "bulk",
    units: "lb",
    weeks: 4,
    days: [
      {
        name: "Monday",
        label: "Upper",
        muscleGroups: [
          {
            muscle: "Chest",
            exerciseId: "flat-barbell-bench-press",
            sets: 2,
          },
          { muscle: "Hamstrings", exerciseId: "rdl", sets: 2 },
        ],
      },
    ],
  });
}

describe("Chisel golden paths", () => {
  it("registers, creates a mesocycle from a template, and shows automatic targets", () => {
    const email = `golden-${unique()}@example.com`;
    cy.registerUi(email, "password123", "Golden User");
    cy.contains("No active mesocycle", { timeout: 15000 }).should("be.visible");

    cy.get('[data-testid="nav-plan"]').first().click();
    cy.get("h1").should("contain", "Plan");
    cy.contains("Full Body 2-Day").should("be.visible");
    cy.contains("Full Body 3-Day").should("not.exist");
    cy.contains("Lower Body Emphasis 4-Day").should("be.visible");
    cy.contains("Upper / Lower 5-Day").should("not.exist");
    cy.contains("Push / Pull / Legs 3-Day").should("not.exist");
    cy.contains("Upper / Lower 4-Day").first().click();
    cy.contains("Use this template").click();

    cy.get('[data-testid="builder-view"]').should("be.visible");
    cy.contains("Thursday").should("be.visible");
    cy.contains("Friday").should("be.visible");
    cy.get('[data-testid="builder-name"]').clear().type("Golden Meso");
    cy.get('[data-testid="builder-increment"]').first().clear().type("5");
    cy.get('[data-testid="builder-base10rm"]').first().clear().type("200");
    cy.get('[data-testid="create-mesocycle-open"]').click();
    cy.contains("Create your mesocycle").should("be.visible");
    cy.get('[data-testid="create-mesocycle-submit"]').click();

    cy.get('[data-testid="workout-view"]', { timeout: 15000 }).should(
      "be.visible",
    );
    cy.contains("Golden Meso").should("be.visible");
    cy.get('[data-testid="exercise-card"]').first().should("contain", "Heavy");
    cy.get('[data-testid="weight-input"]')
      .first()
      .should("have.attr", "step", "5")
      .and("have.value", "190");
    cy.contains("10RM").should("not.exist");
    cy.get('[data-testid="exercise-card"]').should(
      "have.length.greaterThan",
      0,
    );
  });

  it("logs a set, opens biofeedback, saves recommendation, and creates next mesocycle", () => {
    const email = `log-${unique()}@example.com`;
    let token: string;
    cy.registerAccount(email, "password123").then((body) => {
      token = body.token;
    });
    cy.then(() => createMesoViaApi(token, "Log Meso"));
    cy.visit("/");
    cy.get('[data-testid="workout-view"]', { timeout: 15000 }).should(
      "be.visible",
    );
    cy.contains("Log Meso").should("be.visible");

    cy.get('[data-testid="weight-input"]').first().clear().type("180");
    cy.get('[data-testid="weight-input"]').first().blur();
    cy.contains("Update future workouts?").should("be.visible");
    cy.contains("Current set only").click();
    // 8 reps is above the derived 7-rep week 1 target, so the app offers to
    // propagate the manual change to future workouts.
    cy.get('[data-testid="reps-input"]').first().clear().type("8");
    cy.get('[data-testid="reps-input"]').first().blur();
    cy.contains("Update future workouts?").should("be.visible");
    cy.contains("Current set only").click();
    cy.get('[data-testid="log-button"]').first().click();
    cy.get('[data-testid="log-button"]').eq(1).click();

    cy.contains("Feedback", { timeout: 10000 }).should("be.visible");
    cy.get('[data-testid="recommended-sets"]').should("not.exist");
    cy.contains("Joint pain").should("not.exist");
    cy.contains("Never got sore").should("not.exist");
    cy.contains("Low pump").click();
    cy.contains("Not enough").click();
    cy.contains("Close").click();

    cy.contains("Feedback saved").should("be.visible");

    cy.get('[data-testid="nav-mesocycles"]').first().click();
    cy.get('[data-testid="mesocycle-row"]')
      .first()
      .find("button")
      .last()
      .click();
    cy.contains("Generate next meso").click();
    cy.get('[data-testid="workout-view"]', { timeout: 15000 }).should(
      "be.visible",
    );
    cy.contains("Log Meso (Next)").should("be.visible");
    cy.get('[data-testid="weight-input"]').first().should("have.value", "185");
  });

  it("skips the automatic biofeedback prompt when set progression is disabled", () => {
    const email = `no-fb-${unique()}@example.com`;
    let token = "";
    cy.registerAccount(email, "password123", "No Feedback User").then(
      (body) => {
        token = body.token;
      },
    );
    cy.then(() =>
      seedMeso(token, {
        name: "Fixed Sets Meso",
        goal: "bulk",
        units: "lb",
        weeks: 4,
        disableSetProgression: true,
        days: [
          {
            name: "Monday",
            muscleGroups: [
              {
                muscle: "Chest",
                exerciseId: "flat-barbell-bench-press",
                sets: 2,
              },
            ],
          },
        ],
      }),
    );
    cy.visit("/");
    cy.get('[data-testid="workout-view"]', { timeout: 15000 }).should(
      "be.visible",
    );
    cy.get('[data-testid="log-button"]').first().click();
    cy.get('[data-testid="log-button"]').eq(1).click();
    cy.get('[role="dialog"]').should("not.exist");
    cy.contains("Feedback saved").should("not.exist");
    // The manual feedback button stays available.
    cy.get('[data-testid="exercise-feedback-button"]').first().click();
    cy.contains("Feedback", { timeout: 10000 }).should("be.visible");
    cy.get('[data-testid="previous-set-recommendation"]').should("not.exist");
  });

  it("prompts before applying manual weight changes to future workouts", () => {
    const email = `correct-${unique()}@example.com`;
    let token = "";
    cy.registerAccount(email, "password123", "Correction User").then((body) => {
      token = body.token;
    });
    cy.then(() => createMesoViaApi(token, "Correction Meso"));
    cy.visit("/");
    cy.get('[data-testid="workout-view"]', { timeout: 15000 }).should(
      "be.visible",
    );
    cy.get('[data-testid="weight-input"]').first().clear().type("160");
    cy.get('[data-testid="weight-input"]').first().blur();
    cy.contains("Update future workouts?").should("be.visible");
    cy.contains("Update future progressions").click();
    cy.get('button[aria-label="Next workout"]').click();
    cy.get('[data-testid="weight-input"]').first().should("have.value", "165");
  });

  it("only asks soreness and joint feedback on later hits in the first week", () => {
    const email = `repeat-${unique()}@example.com`;
    let token = "";
    cy.registerAccount(email, "password123", "Repeat User").then((body) => {
      token = body.token;
    });
    cy.then(() =>
      seedMeso(token, {
        name: "Repeat Meso",
        goal: "bulk",
        units: "lb",
        weeks: 4,
        days: [
          {
            name: "Monday",
            muscleGroups: [
              {
                muscle: "Chest",
                exerciseId: "flat-barbell-bench-press",
                sets: 2,
              },
            ],
          },
          {
            name: "Thursday",
            muscleGroups: [
              {
                muscle: "Chest",
                exerciseId: "flat-barbell-bench-press",
                sets: 2,
              },
            ],
          },
        ],
      }),
    );
    cy.visit("/");
    cy.get('[data-testid="workout-view"]', { timeout: 15000 }).should(
      "be.visible",
    );
    cy.get('[data-testid="log-button"]').first().click();
    cy.get('[data-testid="log-button"]').eq(1).click();
    cy.contains("Feedback", { timeout: 10000 }).should("be.visible");
    cy.contains("Joint pain").should("not.exist");
    cy.contains("Never got sore").should("not.exist");
    cy.contains("Close").click();
    cy.get('button[aria-label="Next workout"]').click();
    cy.get('[data-testid="log-button"]').first().click();
    cy.get('[data-testid="log-button"]').eq(1).click();
    cy.contains("Feedback", { timeout: 10000 }).should("be.visible");
    cy.contains("Joint pain").should("be.visible");
    cy.contains("Never got sore").should("be.visible");
  });

  it("uses deload targets and only asks soreness/joint on early deload workouts", () => {
    const email = `deload-${unique()}@example.com`;
    let token = "";
    cy.registerAccount(email, "password123", "Deload User").then((body) => {
      token = body.token;
    });
    cy.then(() =>
      seedMeso(token, {
        name: "Deload Meso",
        goal: "bulk",
        units: "lb",
        weeks: 5,
        days: [
          {
            name: "Monday",
            muscleGroups: [
              {
                muscle: "Chest",
                exerciseId: "flat-barbell-bench-press",
                sets: 2,
              },
            ],
          },
          {
            name: "Thursday",
            muscleGroups: [
              {
                muscle: "Chest",
                exerciseId: "flat-barbell-bench-press",
                sets: 2,
              },
            ],
          },
        ],
      }),
    );
    cy.visit("/");
    cy.get('[data-testid="workout-view"]', { timeout: 15000 }).should(
      "be.visible",
    );
    for (let i = 0; i < 8; i++) {
      cy.get('button[aria-label="Next workout"]').click();
    }
    cy.get('[data-testid="weight-input"]').first().should("have.value", "175");
    cy.get('[data-testid="reps-input"]').first().should("have.value", "3");
    cy.contains("RIR").should("not.exist");
    cy.get('[data-testid="log-button"]').first().click();
    cy.get('[data-testid="log-button"]').eq(1).click();
    cy.contains("Feedback", { timeout: 10000 }).should("be.visible");
    cy.contains("Joint pain").should("be.visible");
    cy.contains("Never got sore").should("be.visible");
    cy.contains("Pump").should("not.exist");
    cy.contains("Effort").should("not.exist");
    cy.contains("Close").click();
    cy.get('button[aria-label="Next workout"]').click();
    cy.get('[data-testid="log-button"]').first().click();
    cy.get('[data-testid="log-button"]').eq(1).click();
    cy.get('[role="dialog"]').should("not.exist");
  });

  it("creates a custom exercise, template, and enforces account isolation", () => {
    const emailA = `a-${unique()}@example.com`;
    const emailB = `b-${unique()}@example.com`;
    let tokenA: string;
    let tokenB: string;

    cy.registerAccount(emailA, "password123", "Account A").then((body) => {
      tokenA = body.token;
    });
    cy.then(() =>
      cy.registerAccount(emailB, "password123", "Account B").then((body) => {
        tokenB = body.token;
      }),
    );

    cy.then(() => {
      getBootstrap(tokenA).then((resA) => {
        const state = resA.body.state as State;
        putState(tokenA, {
          ...state,
          customExercises: [
            ...state.customExercises,
            {
              id: "cex_a_only",
              name: "A Only Machine Press",
              muscle: "Chest",
              equipment: "Machine",
              repStart: 10,
              repEnd: 15,
              base10rm: 80,
              weightIncrement: 5,
              isCompound: false,
              custom: true,
            },
          ],
        }).then((saved) => {
          const updated = saved.body.state as State;
          // Stale revision is rejected instead of clobbering the newer state.
          cy.request({
            method: "PUT",
            url: "/api/app/state",
            headers: auth(tokenA),
            body: { ...state, customExercises: [] },
            failOnStatusCode: false,
          }).then((conflict) => {
            expect(conflict.status).to.eq(409);
            expect(updated.revision).to.be.greaterThan(state.revision);
          });
        });
      });
      createMesoViaApi(tokenA, "A Private Meso");
    });

    cy.then(() => {
      // B cannot see A's custom exercise or mesocycle.
      getBootstrap(tokenB).then((resB) => {
        expect(resB.body.state.customExercises).to.have.length(0);
        expect(resB.body.state.mesocycles).to.have.length(0);
      });
      // B saving their own state must not touch A's state.
      getBootstrap(tokenB).then((resB) => {
        putState(tokenB, {
          ...resB.body.state,
          customExercises: [
            {
              id: "cex_b_only",
              name: "Hijacked",
              muscle: "Chest",
              equipment: "Machine",
              repStart: 10,
              repEnd: 15,
              base10rm: 60,
              weightIncrement: 5,
              isCompound: false,
              custom: true,
            },
          ],
        });
      });
      getBootstrap(tokenA).then((resA) => {
        expect(
          resA.body.state.customExercises.map(
            (ex: { name: string }) => ex.name,
          ),
        ).to.deep.eq(["A Only Machine Press"]);
        expect(resA.body.state.mesocycles).to.have.length(1);
      });
    });

    // Custom exercise UI path as A.
    cy.then(() => {
      cy.window().then((win) =>
        win.localStorage.setItem("chisel-token", tokenA),
      );
    });
    cy.visit("/");
    cy.get('[data-testid="custom-exercises-view"]', { timeout: 15000 }).should(
      "not.exist",
    );
    cy.get('[data-testid="nav-custom"]').first().click();
    cy.get('[data-testid="new-custom-exercise"]').click();
    cy.get('input[placeholder="Machine AB Push"]')
      .clear()
      .type("Cable Pullover");
    cy.get('[data-testid="save-custom-exercise"]').click();
    cy.contains("Cable Pullover").should("be.visible");

    cy.get('[data-testid="nav-templates"]').first().click();
    cy.get('[data-testid="new-template-button"]').click();
    cy.get('[data-testid="builder-name"]').clear().type("My E2E Template");
    cy.get('[data-testid="save-template-open"]').click();
    cy.get('[data-testid="save-template-submit"]').click();
    cy.get('[data-testid="templates-view"]').should("be.visible");
    cy.contains("My E2E Template").should("be.visible");
  });

  it("supports offline logging with local cache and syncs when back online", () => {
    const email = `offline-${unique()}@example.com`;
    let token: string = "";
    cy.registerAccount(email, "password123", "Offline User").then((body) => {
      token = body.token;
    });
    cy.then(() => createMesoViaApi(token, "Offline Meso"));
    cy.reload();
    cy.get('[data-testid="workout-view"]', { timeout: 15000 }).should(
      "be.visible",
    );

    cy.window().then((win) => {
      Object.defineProperty(win.navigator, "onLine", {
        configurable: true,
        get: () => false,
      });
      win.dispatchEvent(new Event("offline"));
    });
    cy.get('[data-testid="offline-banner"]', { timeout: 10000 }).should(
      "be.visible",
    );
    cy.get('[data-testid="weight-input"]').first().clear().type("999");
    cy.get('[data-testid="weight-input"]').first().blur();
    cy.contains("Update future workouts?").should("be.visible");
    cy.contains("Current set only").click();
    cy.get('[data-testid="reps-input"]').first().clear().type("8");
    cy.get('[data-testid="reps-input"]').first().blur();
    cy.contains("Update future workouts?").should("be.visible");
    cy.contains("Current set only").click();
    cy.get('[data-testid="log-button"]').first().click();
    cy.get('[data-testid="log-button"]').eq(1).click();
    cy.get('[data-testid="recommended-sets"]').should("not.exist");
    cy.contains("Low pump").click();
    cy.contains("Not enough").click();
    cy.contains("Close").click();
    cy.contains("Feedback saved").should("be.visible");

    cy.window().then((win) => {
      Object.defineProperty(win.navigator, "onLine", {
        configurable: true,
        get: () => true,
      });
      win.dispatchEvent(new Event("online"));
    });
    cy.get('[data-testid="sync-status"]', { timeout: 15000 }).should(
      "contain",
      "Synced",
    );
    cy.then(() =>
      cy.request({
        url: "/api/app/state",
        headers: { Authorization: `Bearer ${token}` },
      }),
    ).then((res) => {
      expect(
        res.body.state.mesocycles[0].days[0].exercises[0].weeks[0].sets[0]
          .weight,
      ).to.eq(999);
    });
  });

  it("autoregulates each set independently across weeks", () => {
    const email = `sets-${unique()}@example.com`;
    let token = "";
    cy.registerAccount(email, "password123").then((body) => {
      token = body.token;
    });
    cy.then(() =>
      seedMeso(token, {
        name: "Set Autoreg",
        goal: "bulk",
        units: "lb",
        weeks: 5,
        days: [
          {
            name: "Monday",
            muscleGroups: [
              {
                muscle: "Chest",
                exerciseId: "flat-barbell-bench-press",
                sets: 2,
              },
            ],
          },
        ],
      }),
    );
    cy.visit("/");
    cy.get('[data-testid="workout-view"]', { timeout: 15000 }).should(
      "be.visible",
    );
    cy.get('button[aria-label="Next workout"]').click();
    cy.get('button[aria-label="Next workout"]').click();
    cy.get('[data-testid="reps-input"]').eq(1).clear().type("6");
    cy.get('[data-testid="reps-input"]').eq(1).blur();
    cy.contains("Update future progressions").click();
    cy.get('button[aria-label="Next workout"]').click();
    // Heavy compounds progress reps every week, so the edited 6 carries
    // through the +1 planned increment; set 1 keeps its own independent path
    // along the derived 7-10 range (week 4 planned first set = 10).
    cy.get('[data-testid="reps-input"]').eq(1).should("have.value", "7");
    cy.get('[data-testid="reps-input"]').eq(0).should("have.value", "10");
  });

  it("uses intensity-tier double progression and light rep resets", () => {
    const email = `isolation-${unique()}@example.com`;
    let token = "";
    cy.registerAccount(email, "password123").then((body) => {
      token = body.token;
    });
    cy.then(() =>
      seedMeso(token, {
        name: "Isolation Meso",
        goal: "bulk",
        units: "lb",
        weeks: 4,
        days: [
          {
            name: "Monday",
            muscleGroups: [
              {
                muscle: "Biceps",
                exerciseId: "barbell-curl",
                sets: 2,
                repStart: 12,
                repEnd: 15,
                base10rm: 32.5,
                weightIncrement: 5,
              },
              {
                muscle: "Biceps",
                exerciseId: "barbell-curl",
                sets: 2,
                repStart: 10,
                repEnd: 15,
                base10rm: 20,
                weightIncrement: 5,
              },
              {
                muscle: "Biceps",
                exerciseId: "barbell-curl",
                sets: 2,
                repStart: 12,
                repEnd: 20,
                base10rm: 50,
                weightIncrement: 2.5,
              },
            ],
          },
        ],
      }),
    );
    cy.visit("/");
    cy.get('[data-testid="workout-view"]', { timeout: 15000 }).should(
      "be.visible",
    );
    cy.get('[data-testid="nav-mesocycles"]').first().click();
    cy.get('[data-testid="mesocycle-row"]')
      .first()
      .find("button")
      .last()
      .click();
    cy.contains("Generate next meso").click();
    cy.get('[data-testid="workout-view"]', { timeout: 15000 }).should(
      "be.visible",
    );
    cy.window().then((win) => {
      win.dispatchEvent(new Event("pagehide"));
      const cached = JSON.parse(
        win.localStorage.getItem("chisel-cache") || "{}",
      );
      const exercises = cached.state.mesocycles[0].days[0].exercises;
      expect(exercises[0].base10rm).to.eq(35);
      expect(exercises[0].repStart).to.eq(12);
      expect(exercises[0].repEnd).to.eq(15);
      expect(exercises[1].base10rm).to.eq(20);
      expect(exercises[1].repStart).to.eq(11);
      expect(exercises[1].repEnd).to.eq(16);
      expect(exercises[2].base10rm).to.eq(52.5);
      expect(exercises[2].repStart).to.eq(10);
      expect(exercises[2].repEnd).to.eq(18);
    });
  });

  it("supports configurable RIR ranges for compounds and isolations", () => {
    const email = `rir-${unique()}@example.com`;
    let token: string = "";
    cy.registerAccount(email, "password123", "RIR User").then((body) => {
      token = body.token;
    });
    cy.then(() => createMesoViaApi(token, "RIR Meso"));
    cy.reload();
    cy.get('[data-testid="workout-view"]', { timeout: 15000 }).should(
      "be.visible",
    );
    // The mesocycle snapshotted the default 3→0 range at creation.
    cy.get('[data-testid="reps-input"]')
      .first()
      .closest(".relative")
      .should("contain", "RIR 3");
    cy.get('[data-testid="nav-settings"]').first().click();
    cy.get('[data-testid="settings-compoundRir-start"]').clear().type("4");
    cy.get('[data-testid="settings-compoundRir-end"]').clear().type("1");
    cy.get('[data-testid="settings-compoundRir-end"]').should(
      "have.value",
      "1",
    );
    cy.get('[data-testid="save-settings"]').click();
    cy.contains("Settings saved").should("be.visible");
    // The settings change applies to new mesocycles only: the existing one
    // keeps its snapshotted 3→0 range.
    cy.get('[data-testid="nav-workout"]').first().click();
    cy.get('[data-testid="reps-input"]')
      .first()
      .closest(".relative")
      .should("contain", "RIR 3");
    cy.then(() => createMesoViaApi(token, "New RIR Meso"));
    cy.reload();
    cy.get('[data-testid="workout-view"]', { timeout: 15000 }).should(
      "be.visible",
    );
    cy.get('[data-testid="reps-input"]')
      .first()
      .closest(".relative")
      .should("contain", "RIR 4");
  });

  it("works on a mobile viewport", () => {
    const email = `mobile-${unique()}@example.com`;
    cy.viewport("iphone-x");
    cy.registerUi(email, "password123", "Mobile User");
    cy.contains("No active mesocycle", { timeout: 15000 }).should("be.visible");
    cy.get('button[aria-label="Open navigation"]').click();
    cy.get('[role="dialog"] [data-testid="nav-plan"]').click();
    cy.get('[data-testid="build-scratch-button"]').click();
    cy.get('[data-testid="builder-view"]').should("be.visible");
    cy.get('[data-testid="builder-name"]').clear().type("Mobile Meso");
    cy.get('[data-testid="create-mesocycle-open"]').click();
    cy.get('[data-testid="create-mesocycle-submit"]').click();
    cy.get('[data-testid="workout-view"]', { timeout: 15000 }).should(
      "be.visible",
    );
    cy.contains("Mobile Meso").should("be.visible");
  });
});
