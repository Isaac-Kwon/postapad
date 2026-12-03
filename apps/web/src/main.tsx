// SPDX-License-Identifier: MIT
// Side-effect imports first: base styles before rendering to prevent FOUC.
import "./styles/base.css";
import { render } from "preact";
import { App } from "./App.js";
import { detectLocale, setLocale } from "./i18n/index.js";
import { registerPostapadSw, requestPersistentStorage } from "./pwa/register.js";
import { readSettings } from "./storage/settings-store.js";

const initialSettings = readSettings();
const resolvedLocale =
  initialSettings.locale === "auto" ? detectLocale() : initialSettings.locale;

const root = document.getElementById("app");
if (root) {
  render(<App />, root);
}

void setLocale(resolvedLocale);
void registerPostapadSw(import.meta.env.BASE_URL);
void requestPersistentStorage();
