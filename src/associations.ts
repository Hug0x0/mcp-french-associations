export type FetchJson = <T>(url: string, timeoutMs?: number) => Promise<T>;
export type Row = Record<string, unknown>;

/** Quotes a text for an Opendatasoft query. A doubled quote is refused by the API: it needs a backslash. */
export function quote(value: string): string {
  return `'${value.replace(/[\\']/g, '\\$&')}'`;
}

export function records(portal: string, dataset: string, params: Record<string, string | number | undefined>): string {
  const url = new URL(`${portal}/api/explore/v2.1/catalog/datasets/${dataset}/records`);
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
  return url.toString();
}

const JOURNAL = 'https://journal-officiel-datadila.opendatasoft.com';
const COMPANIES = 'https://recherche-entreprises.api.gouv.fr/search';

async function communeCode(name: string, department: string | undefined, fetchJson: FetchJson): Promise<string> {
  if (/^(\d{5}|2[abAB]\d{3})$/.test(name)) return name.toUpperCase();
  const url = new URL('https://geo.api.gouv.fr/communes');
  url.searchParams.set('nom', name);
  if (department) url.searchParams.set('codeDepartement', department.toUpperCase());
  url.searchParams.set('fields', 'nom,code');
  url.searchParams.set('limit', '20');
  const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const matches = (await fetchJson<Array<{ nom: string; code: string }>>(url.toString())).filter((c) => plain(c.nom) === plain(name));
  if (matches.length === 1) return matches[0].code;
  if (!matches.length) throw new Error(`No commune is called "${name}"`);
  throw new Error(`Several communes are called "${name}". Add a department or use an INSEE code: ${matches.map((m) => m.code).join(', ')}`);
}

interface Company {
  siren: string; nom_complet: string; date_creation?: string; etat_administratif?: string; activite_principale?: string;
  siege?: { libelle_commune?: string; code_postal?: string }; complements?: { identifiant_association?: string | null };
  matching_etablissements?: Array<{ libelle_commune?: string; code_postal?: string; etat_administratif?: string }>;
}

/** Officers' names are left out on purpose: they are private individuals. */
function association(c: Company) {
  const local = (c.matching_etablissements ?? []).filter((e) => e.etat_administratif === 'A').map((e) => [e.code_postal, e.libelle_commune].filter(Boolean).join(' '));
  return {
    name: c.nom_complet, siren: c.siren, rna: c.complements?.identifiant_association ?? null, created: c.date_creation ?? null,
    active: c.etat_administratif === 'A', activity_code: c.activite_principale ?? null,
    head_office: [c.siege?.code_postal, c.siege?.libelle_commune].filter(Boolean).join(' ') || null,
    matching_places: [...new Set(local)],
  };
}

export async function searchAssociations(search: { query?: string; commune?: string; department?: string; page: number; limit: number }, fetchJson: FetchJson) {
  if (!search.query && !search.commune && !search.department) throw new Error('Give a query, a commune or a department.');
  const url = new URL(COMPANIES);
  url.searchParams.set('est_association', 'true');
  url.searchParams.set('etat_administratif', 'A');
  if (search.query) url.searchParams.set('q', search.query);
  if (search.commune) url.searchParams.set('code_commune', await communeCode(search.commune, search.department, fetchJson));
  else if (search.department) url.searchParams.set('departement', search.department.toUpperCase());
  url.searchParams.set('page', String(search.page));
  url.searchParams.set('per_page', String(search.limit));
  const data = await fetchJson<{ results: Company[]; total_results: number }>(url.toString());
  // The register also returns associations whose local branch has closed.
  const found = data.results.map(association);
  const open = search.commune ? found.filter((a) => a.matching_places.length) : found;
  return {
    total_count: data.total_results, page: search.page, associations: open,
    ...(open.length < found.length && { left_out_because_closed_here: found.length - open.length }),
    note: 'Only associations with a SIREN number: those with staff, public grants or taxes. The query matches names, not purposes. For small or recent associations, or to search by purpose, use french_associations_search_announcements.',
    source: 'https://annuaire-entreprises.data.gouv.fr/',
  };
}

export const EVENTS = { creation: 'Création', change: 'Modification', dissolution: 'Dissolution' } as const;
export type Event = keyof typeof EVENTS;

export async function searchAnnouncements(search: { query?: string; rna?: string; commune?: string; department?: string; event?: Event; since?: string; limit: number }, fetchJson: FetchJson) {
  const where = [
    search.query && `search(${quote(search.query)})`,
    search.rna && `numero_rna=${quote(search.rna.toUpperCase())}`,
    search.commune && `commune_actuelle=${quote(search.commune)}`,
    search.department && `departement_code=${quote(search.department.toUpperCase())}`,
    search.event && `typeavis=${quote(EVENTS[search.event])}`,
    search.since && `dateparution >= date'${search.since}'`,
  ].filter(Boolean).join(' and ');
  if (!where) throw new Error('Give at least one filter.');
  const { total_count, results } = await fetchJson<{ total_count: number; results: Row[] }>(records(JOURNAL, 'jo_associations', {
    select: 'numero_rna,titre,titre_nouveau,titre_ancien,objet,typeavis,dateparution,commune_actuelle,codepostal_actuel,departement_libelle,domaine_activite_libelle_categorise,siteweb,url_pdf',
    where, order_by: 'dateparution desc', limit: search.limit,
  }));
  return {
    total_count,
    announcements: results.map((r) => ({
      rna: r.numero_rna, name: r.titre_nouveau ?? r.titre ?? r.titre_ancien,
      ...(r.titre_nouveau && r.titre_ancien ? { former_name: r.titre_ancien } : {}),
      event: r.typeavis, published: r.dateparution, purpose: r.objet, topics: Array.isArray(r.domaine_activite_libelle_categorise) ? r.domaine_activite_libelle_categorise.map((t) => String(t).replace(/\/$/, '')) : null,
      place: [r.codepostal_actuel, r.commune_actuelle].filter(Boolean).join(' ') || null, department: r.departement_libelle, website: r.siteweb, notice: r.url_pdf,
    })),
    note: 'Notices of the Journal officiel. An association can have closed without publishing its dissolution. Street addresses are left out: they are often a home.',
    source: 'https://www.journal-officiel.gouv.fr/pages/associations-recherche/',
  };
}

export async function getAssociation(id: string, fetchJson: FetchJson) {
  const key = id.replace(/\s/g, '').toUpperCase();
  if (!/^(W\w{9}|\d{9})$/.test(key)) throw new Error('Give an RNA number (W followed by 9 characters) or a SIREN number (9 digits).');
  const url = new URL(COMPANIES);
  url.searchParams.set('q', key);
  url.searchParams.set('per_page', '5');
  const { results } = await fetchJson<{ results: Company[] }>(url.toString());
  const company = results.find((c) => c.siren === key || c.complements?.identifiant_association === key);
  const rna = key.startsWith('W') ? key : company?.complements?.identifiant_association;
  const history = rna ? await searchAnnouncements({ rna, limit: 50 }, fetchJson) : null;
  if (!company && !history?.total_count) throw new Error(`No association found for ${id}`);
  return {
    company_register: company ? association(company) : null,
    journal_officiel: history?.announcements ?? [],
    note: 'No SIREN record means the association never needed one; it can still be active.',
  };
}
