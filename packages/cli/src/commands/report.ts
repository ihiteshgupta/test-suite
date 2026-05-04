import kleur from "kleur";

export async function reportCommand(project: string): Promise<void> {
  console.log(
    kleur.yellow("! ") +
      `report for "${project}" lands in Phase 3.\n` +
      kleur.dim(
        "  Coverage matrix dashboard: element × state × input, with red cells = uncovered."
      )
  );
}
