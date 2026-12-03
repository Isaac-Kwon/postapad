// SPDX-License-Identifier: MIT
// Side-effect imports first: base styles before rendering to prevent FOUC.
import "./styles/base.css";
import { render } from "preact";
import { App } from "./App.js";
import { detectLocale, setLocale } from "./i18n/index.js";

const root = document.getElementById("app");
if (root) {
  render(<App />, root);
}

void setLocale(detectLocale());
