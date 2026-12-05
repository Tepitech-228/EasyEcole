import { Sequelize } from "sequelize";

const REQUIRED_TYPES = ["traitement_preventif", "traitement_curatif"];

export async function ensureSanteConsultationTypes(sequelize: Sequelize): Promise<void> {
  const [columns] = await sequelize.query("SHOW COLUMNS FROM `san_consultations` LIKE 'type'");
  const typeColumn = (columns as Array<{ Type?: string }>)[0];
  if (!typeColumn?.Type) return;

  const currentType = String(typeColumn.Type);
  if (REQUIRED_TYPES.every(type => currentType.includes(`'${type}'`))) return;

  await sequelize.query(
    "ALTER TABLE `san_consultations` MODIFY COLUMN `type` " +
    "ENUM('consultation','incident','visite','traitement_preventif','traitement_curatif') " +
    "NOT NULL DEFAULT 'consultation'"
  );
  console.log("[ensureSanteConsultationTypes] Types de traitements préventifs et curatifs ajoutés");
}
