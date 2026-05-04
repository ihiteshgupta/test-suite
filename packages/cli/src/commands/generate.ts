import kleur from "kleur";

export async function generateCommand(project: string): Promise<void> {
  console.log(
    kleur.yellow("! ") +
      `generate for "${project}" lands in Phase 2.\n` +
      kleur.dim(
        "  Claude will read inventory.json and emit exhaustive Playwright specs."
      )
  );
}
