# mcp-french-associations

MCP server for French associations: RNA, JOAFE, grants/subventions, and public dataset discovery.

## What you can ask

- "Which climbing associations are there in Haute-Savoie?"
- "Which associations were created in Annecy this month?"

## Tools

| Tool | What it does |
|---|---|
| `french_associations_search` | Active associations by name, commune or department |
| `french_associations_search_announcements` | Associations created, changed or dissolved, by purpose, place or date (Journal officiel) |
| `french_associations_get_association` | One association by RNA or SIREN number, with its history |
| `french_associations_search_datasets`, `french_associations_get_dataset`, `french_associations_search_subsidies` | Datasets about associations and grants |
| `french_associations_build_search_plan` | Queries to continue a search elsewhere |

No API key is needed. Officers' names and street addresses are left out on purpose.

## Install

Requires Node.js 20+.

```bash
claude mcp add french-associations -- npx -y mcp-french-associations
```

From source:

```bash
npm install
npm run build
npm test
npm run dev
```

## Claude Desktop

```json
{
  "mcpServers": {
    "french-associations": {
      "command": "npx",
      "args": ["-y", "mcp-french-associations"]
    }
  }
}
```

## Sources

- RNA data on data.gouv.fr: https://www.data.gouv.fr/datasets/repertoire-national-des-associations/
- JOAFE: https://www.journal-officiel.gouv.fr/pages/associations/
- Public subsidies data: https://www.data.gouv.fr/datasets/?q=subventions+associations
- data.gouv.fr API: https://doc.data.gouv.fr/api/reference/
- Journal officiel des associations: https://www.journal-officiel.gouv.fr/pages/associations-recherche/
- Company search: https://recherche-entreprises.api.gouv.fr/

## Publishing

See [docs/publishing.md](docs/publishing.md).

## Glama / Docker

The repo includes `Dockerfile` and `glama.json`.

Build steps:

```json
["npm install", "npm run build"]
```

CMD arguments:

```json
["node", "dist/index.js"]
```

## Safety

This MCP helps agents discover and summarize public sources. It is not an official authority. Verify decisions against the competent public service or original data producer.

## License

MIT
