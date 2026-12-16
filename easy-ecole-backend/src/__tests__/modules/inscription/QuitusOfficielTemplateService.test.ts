import QuitusOfficielTemplateService from '../../../modules/inscription/services/QuitusOfficielTemplateService'

describe('QuitusOfficielTemplateService', () => {
  it('remplit le formulaire officiel ESA avec les données étudiantes échappées', () => {
    const html = QuitusOfficielTemplateService.render({
      nomComplet: 'Etudiant <script>alert(1)</script>',
      emetteurNomComplet: 'Utilisateur <script>alert(2)</script>',
      matricule: 'ESA-2026-001',
      niveauFiliere: 'Deuxième année, filière Informatique',
      anneeAcademique: '2026-2027',
      dateDelivrance: new Date(2026, 10, 29),
    })

    expect(html).toContain('QUITUS')
    expect(html).toContain('ESA-2026-001')
    expect(html).toContain('Deuxième année, filière Informatique')
    expect(html).toContain('2026-2027')
    expect(html).toContain('Etudiant &lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('Utilisateur &lt;script&gt;alert(2)&lt;/script&gt;')
    expect(html).toContain('Émis par')
    expect(html).not.toContain('Dr Charles B. BIRREGAH')
    expect(html).toContain('atteste de la régularité financière de l’étudiant envers l’ESA')
    expect(html).toContain('les frais d’inscription et de scolarité exigibles pour cette année ont été intégralement réglés')
    expect(html).toContain('Il est établi pour servir et valoir ce que de droit.')
    expect(html).toContain('padding: 45mm 10mm 50mm 35mm;')
    expect(html).toContain('padding: 22mm 10mm 50mm 35mm;')
    expect(html).not.toContain('libéré de tout engagement comptable')
    expect(html).not.toContain('WILIFI Mèdéalè')
  })
})
