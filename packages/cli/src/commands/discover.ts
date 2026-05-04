import kleur from "kleur";

export async function discoverCommand(project: string): Promise<void> {
  console.log(
    kleur.yellow("! ") +
      `discover for "${project}" lands in Phase 1.\n` +
      kleur.dim(
        "  It will crawl the web UI, parse OpenAPI specs, and produce inventory.json."
      )
  );
}
