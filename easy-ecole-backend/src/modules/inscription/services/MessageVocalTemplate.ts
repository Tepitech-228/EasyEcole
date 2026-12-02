export function rendreMessageVocal(template: string, variables: Record<string, string>): string {
  const rendered = template.replace(/\{([^{}]+)\}/g, (_match, key: string) => {
    if (!(key in variables) || !variables[key].trim()) {
      throw new Error(`La variable {${key}} est vide ou inconnue.`);
    }
    return variables[key];
  }).trim();
  if (!rendered) throw new Error("Le message vocal final est vide.");
  if (/[{}]/.test(rendered)) throw new Error("Le message contient une variable dynamique non résolue.");
  return rendered;
}
