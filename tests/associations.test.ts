import { describe, expect, it } from 'vitest';
import { getAssociation, searchAnnouncements, searchAssociations, type FetchJson } from '../src/associations.js';

const reply = (handler: (url: URL) => unknown): FetchJson => async <T>(url: string) => handler(new URL(url)) as T;
const club = {
  siren: '512241498', nom_complet: 'PASSY ESCALADE', etat_administratif: 'A', dirigeants: [{ nom: 'PRIVATE PERSON' }],
  complements: { identifiant_association: 'W742000834' }, matching_etablissements: [{ libelle_commune: 'PASSY', code_postal: '74480', etat_administratif: 'A' }],
};

describe('associations', () => {
  it('leaves out private people and branches that closed', async () => {
    const result = await searchAssociations({ query: 'escalade', commune: '74208', page: 1, limit: 10 }, reply(() => ({
      total_results: 2, results: [club, { ...club, siren: '1', matching_etablissements: [{ libelle_commune: 'PASSY', etat_administratif: 'F' }] }],
    })));
    expect(result.associations.map((a) => a.siren)).toEqual(['512241498']);
    expect(result).toMatchObject({ left_out_because_closed_here: 1 });
    expect(JSON.stringify(result)).not.toContain('PRIVATE PERSON');
  });

  it('asks for a department when a commune name is ambiguous', async () => {
    const fetchJson = reply(() => [{ nom: 'Saint-Denis', code: '97411' }, { nom: 'Saint-Denis', code: '93066' }]);
    await expect(searchAssociations({ commune: 'Saint Denis', page: 1, limit: 5 }, fetchJson)).rejects.toThrow(/97411, 93066/);
  });

  it('never asks for street addresses', async () => {
    await searchAnnouncements({ query: "l'escalade", event: 'creation', limit: 5 }, reply((url) => {
      expect(url.searchParams.get('select')).not.toContain('adresse');
      expect(url.searchParams.get('where')).toBe("search('l\\'escalade') and typeavis='Création'");
      return { total_count: 0, results: [] };
    }));
    await expect(searchAnnouncements({ limit: 5 }, reply(() => ({})))).rejects.toThrow(/filter/);
  });

  it('refuses a malformed identifier', async () => {
    await expect(getAssociation('escalade', reply(() => ({})))).rejects.toThrow(/RNA/);
  });
});
