import { CursusApprenant } from 'src/app/data/modules/inscription/models/CursusApprenant.model';
import { DemandeInscription } from 'src/app/data/modules/inscription/models/DemandeInscription.model';
import { NiveauEtude } from 'src/app/data/modules/inscription/models/NiveauEtude.model';
import { Parcours } from 'src/app/data/modules/inscription/models/Parcours.model';
import { Utilisateur } from 'src/app/data/modules/auth/models/Utilisateur.model';
import { CursusApprenantService } from 'src/app/data/modules/inscription/services/cursus-apprenant.service';
import { NiveauEtudeService } from 'src/app/data/modules/inscription/services/niveau-etude.service';
import { ParcoursService } from 'src/app/data/modules/inscription/services/parcours.service';
import { ReaffectationFilierePageComponent } from './reaffectation-filiere-page.component';

describe('ReaffectationFilierePageComponent', () => {
  let component: ReaffectationFilierePageComponent;

  const niveau = (id: string, libelle: string): NiveauEtude => ({ id, libelle } as NiveauEtude);
  const parcours = (id: string, titre: string, type: string): Parcours => ({ id, titre, type } as Parcours);

  beforeEach(() => {
    component = new ReaffectationFilierePageComponent(
      {} as CursusApprenantService,
      {} as ParcoursService,
      {} as NiveauEtudeService
    );
  });

  it('propose les niveaux Licence 1 à 3 puis Master 1 et 2 dans cet ordre', () => {
    component.niveauxList = [
      niveau('m2', 'Master 2'),
      niveau('l3', 'Licence 3'),
      niveau('other', 'BTS 1'),
      niveau('m1', 'Master 1'),
      niveau('l1', 'LICENCE1'),
      niveau('l2', 'Licence 2')
    ];

    expect(component.niveauxDisponibles.map(item => item.id)).toEqual(['l1', 'l2', 'l3', 'm1', 'm2']);
  });

  it('affiche toutes les filières sans filtrer par cycle', () => {
    component.parcoursList = [
      parcours('master', 'Master Informatique', 'MASTER'),
      parcours('licence', 'Licence Gestion', 'LICENCE')
    ];

    expect(component.parcoursDisponibles.map(item => item.id)).toEqual(['licence', 'master']);
  });

  it('exige une filière du cycle choisi quand une réaffectation de niveau change de cycle', () => {
    const licence = parcours('licence', 'Licence Gestion', 'LICENCE');
    const master = parcours('master', 'Master Informatique', 'MASTER');
    const licence1 = niveau('l1', 'Licence 1');
    const master1 = niveau('m1', 'Master 1');
    component.parcoursList = [licence, master];
    component.niveauxList = [licence1, master1];
    component.selectedCursus = {
      id: 'cursus-1',
      parcoursId: licence.id,
      parcours: licence,
      niveauEtudeId: licence1.id,
      niveauEtude: licence1,
      demandeInscriptionId: 'demande-1',
      demandeInscription: new DemandeInscription()
    } as CursusApprenant;
    component.selectedAction = 'niveau';
    component.selectedNiveauEtudeId = master1.id;

    expect(component.changementSelectionne).toBeFalse();

    component.selectedParcoursId = master.id!;
    expect(component.changementSelectionne).toBeTrue();
  });

  it('refuse la réaffectation de niveau si le cursus n’a pas de demande liée', () => {
    const cursus: CursusApprenant = {
      id: 'cursus-2',
      demandeInscriptionId: undefined,
      demandeInscription: undefined
    };

    component.selectionnerEtudiant({
      utilisateurId: 'etudiant-2',
      utilisateur: new Utilisateur(),
      cursus
    }, 'niveau');

    expect(component.selectedAction).toBeNull();
  });

  it('permet de réaffecter la filière sans demande d’inscription', () => {
    const filiereActuelle = parcours('licence-1', 'Gestion', 'LICENCE');
    const filiereCible = parcours('licence-2', 'Communication', 'LICENCE');
    const niveauActuel = niveau('l1', 'Licence 1');
    component.parcoursList = [filiereActuelle, filiereCible];
    component.niveauxList = [niveauActuel];

    component.selectionnerEtudiant({
      utilisateurId: 'etudiant-3',
      utilisateur: new Utilisateur(),
      cursus: {
        id: 'cursus-3',
        parcoursId: filiereActuelle.id,
        parcours: filiereActuelle,
        niveauEtudeId: niveauActuel.id,
        niveauEtude: niveauActuel
      }
    }, 'filiere');
    component.selectedParcoursId = filiereCible.id!;

    expect(component.changementSelectionne).toBeTrue();
  });
});
