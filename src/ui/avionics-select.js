"use strict";

/* Aporia Atelier — Avionics Precision-Instrument Selector Popover (avionics-select.js)
 *
 * Thin compatibility re-export delegating directly to the 9-way shared
 * implementation inside pipeline-guide-ui.js.
 */

const {
  createAvionicsSelect,
  closeActiveAvionicsPopovers,
  replaceSettingDropdownWithAvionicsSelect,
  createAvionicsRockerSwitch,
  renderSemicircularAvionicsGaugeSvg,
  mountAvionicsSvg,
  bindObsidianShareKitToggle,
} = require("./pipeline-guide-ui.js");

module.exports = {
  createAvionicsSelect,
  closeActiveAvionicsPopovers,
  replaceSettingDropdownWithAvionicsSelect,
  createAvionicsRockerSwitch,
  renderSemicircularAvionicsGaugeSvg,
  mountAvionicsSvg,
  bindObsidianShareKitToggle,
};
