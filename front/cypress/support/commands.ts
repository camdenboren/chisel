// SPDX-FileCopyrightText: Camden Boren
// SPDX-License-Identifier: GPL-3.0-or-later

declare global {
  namespace Cypress {
    interface Chainable<Subject = any> {
      registerAccount(
        email: string,
        password: string,
        name?: string,
      ): Chainable<{
        token: string;
        user: { id: string; email: string; name: string };
      }>;
      loginUi(email: string, password: string): Chainable<Subject>;
      registerUi(
        email: string,
        password: string,
        name?: string,
      ): Chainable<Subject>;
    }
  }
}

export {};

Cypress.Commands.add(
  "registerAccount",
  (email, password, name = "Test User") => {
    cy.request({
      method: "POST",
      url: "/api/app/auth/register",
      body: { email, password, name },
    }).then((res) => {
      cy.visit("/", {
        onBeforeLoad(win) {
          win.localStorage.setItem("chisel-token", res.body.token);
        },
      });
      return cy.wrap(res.body);
    });
  },
);

Cypress.Commands.add("loginUi", (email, password) => {
  cy.visit("/");
  cy.get('[data-testid="login-email"]').clear().type(email);
  cy.get('[data-testid="login-password"]').clear().type(password);
  cy.get('[data-testid="login-submit"]').click();
});

Cypress.Commands.add("registerUi", (email, password, name = "Test User") => {
  cy.visit("/");
  cy.contains("Create account").click();
  cy.get("#reg-name").clear().type(name);
  cy.get('[data-testid="register-email"]').clear().type(email);
  cy.get('[data-testid="register-password"]').clear().type(password);
  cy.get('[data-testid="register-submit"]').click();
});
