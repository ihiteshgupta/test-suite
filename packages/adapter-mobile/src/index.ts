/**
 * @mtest/adapter-mobile — mobile-layer test emission via Maestro YAML.
 *
 * Phase 4 emits YAML; execution is shell-out to the Maestro CLI in a later
 * phase (needs an emulator and a real device, not Node-friendly to test
 * hermetically).
 */
export {
  emitMaestroFlows,
  runMaestroFlow,
  type MaestroFlow,
} from "./maestro.js";
