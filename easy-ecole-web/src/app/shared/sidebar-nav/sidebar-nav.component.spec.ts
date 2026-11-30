import { MenuPole } from 'src/app/core/services/menu.service';
import { filterMenuPoles } from './sidebar-nav.component';
import { SidebarNavComponent } from './sidebar-nav.component';
import { throwError } from 'rxjs';

describe('filterMenuPoles', () => {
  const poles: MenuPole[] = [
    {
      label: 'Pédagogique',
      icon: 'school',
      groups: [
        {
          label: 'Cours',
          items: [
            { label: 'Liste des cours', route: '/cours', icon: 'book' },
            { label: 'Enseignants', route: '/enseignants', icon: 'people' }
          ]
        }
      ]
    },
    {
      label: 'Financier',
      icon: 'finance',
      groups: [
        {
          label: 'Paiements',
          items: [
            { label: 'Bordereaux à traiter', route: '/bordereaux', icon: 'receipt' },
            { label: 'Historique', route: '/historique', icon: 'history' }
          ]
        }
      ]
    }
  ];

  it('finds matching items across poles and ignores accents and case', () => {
    const results = filterMenuPoles(poles, '  ENSEIGNANTS  ');

    expect(results.length).toBe(1);
    expect(results[0].label).toBe('Pédagogique');
    expect(results[0].groups[0].items.map(item => item.label)).toEqual(['Enseignants']);
  });

  describe('SidebarNavComponent site selection', () => {
    it('restores the previous site and shows the server error when switching is rejected', () => {
      const authService = {
        definirSiteActif: jasmine.createSpy().and.returnValue(
          throwError({ error: { message: 'Vous n’êtes pas affecté à ce site' } })
        )
      };
      const component = new SidebarNavComponent(
        {} as any,
        authService as any,
        {} as any,
        {} as any
      );
      component.siteActifId = 1;

      component.changerSite({ target: { value: '2' } } as any);

      expect(authService.definirSiteActif).toHaveBeenCalledWith(2);
      expect(component.siteActifId).toBe(1);
      expect(component.siteError).toBe('Vous n’êtes pas affecté à ce site');
      expect(component.siteLoading).toBe(false);
    });
  });

  it('shows all items when a pole or group label matches', () => {
    const poleResults = filterMenuPoles(poles, 'pedagogique');
    const groupResults = filterMenuPoles(poles, 'paiements');

    expect(poleResults[0].groups[0].items.length).toBe(2);
    expect(groupResults[0].groups[0].items.length).toBe(2);
  });

  it('returns no results for a query with no matching label', () => {
    expect(filterMenuPoles(poles, 'absent')).toEqual([]);
    expect(filterMenuPoles(poles, '   ')).toEqual([]);
  });
});
