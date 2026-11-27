# Threat Intelligence Tarot

A searchable, exportable view of MITRE ATT&CK adversary groups and their documented behavior. The project uses a 78-card tarot structure as a visual index: 22 Major Arcana positions and four 14-card suits. The imagery and card positions are a navigation motif, not an intelligence judgment.

## Features

- Synchronizes active Enterprise ATT&CK intrusion sets, group-to-technique relationships, tactics, platforms, aliases, and sector-target relationships from MITRE's official STIX 2.1 bundle.
- Builds a deterministic 78-card catalog from group IDs. A group's position is assigned by sorted ATT&CK ID; it does not signify archetypal similarity, capability, sophistication, intent, prevalence, or risk.
- Search and filter groups by alias, sector, technique ID, tactic, or suit.
- Daily card selected deterministically by UTC date.
- Three-card draw with a shareable URL and downloadable Markdown field note.
- Group comparison with shared technique IDs highlighted.
- Technique explorer with official ATT&CK links and group associations.
- Export of individual SVG cards and a MITRE ATT&CK Navigator-compatible JSON layer.
- Optional procedural reveal tone generated with the Web Audio API. No audio files or external fonts are loaded.

## Data source and counts

The project does not bundle MITRE's STIX dataset. This keeps the source repository small and makes the provenance visible. On first use, run the sync command below. The app computes the number of group-technique associations, unique technique IDs, and tactics from the imported release; it does not hardcode a count or convert those counts into a risk score.

The default source is the latest Enterprise ATT&CK STIX 2.1 bundle maintained by MITRE. To reproduce an earlier release, set `ATTACK_STIX_URL` to that version's bundle URL before running the sync. The generated `data/deck.json` records the URL, sync timestamp, release hint, and source-derived data. Commit that generated file only if you intend to publish a snapshot of the imported dataset and have reviewed MITRE's current terms.

This independent project is not affiliated with or endorsed by MITRE. MITRE ATT&CK is a registered trademark of The MITRE Corporation; ATT&CK data is subject to the [terms published by MITRE](https://attack.mitre.org/resources/terms-of-use/).

## Run locally

Requires Node.js 20.9 or later and npm.

```bash
npm install
npm run sync:attack
npm run dev
```

Open `http://localhost:3000`. The sync command fetches the official STIX bundle and writes the compact, app-specific 78-card view to `data/deck.json`. The app can also run before a sync and shows the setup command in its empty state.

To use a pinned release, set `ATTACK_STIX_URL` in your shell to an official versioned bundle URL before running the sync command. The script does not load `.env.local`. The source file has a 100 MB response-size guard and validates the STIX bundle shape before writing output.

## Exports

- **Navigator layer:** exports the ATT&CK Navigator 2.2 layer format. Each entry links a technique and tactic to the group or groups whose STIX relationship supports it. A display score of 75 is only a visual weight; it is not a risk or prevalence measure.
- **SVG card:** produces a self-contained portrait SVG without remote assets.
- **Markdown field note:** includes group and technique names, IDs, tactic labels, and official ATT&CK references.
- **Share URLs:** a spread or comparison can be reopened from its URL after the same dataset has been synchronized.

## Implementation notes

```text
app/                  Next.js App Router entry point and visual system
components/           Search, card deck, comparison, and export interface
data/deck.json        Generated compact view of the selected ATT&CK release
lib/deck.ts           Dataset types and technique index
scripts/sync-attack.ts  STIX relationship mapper and deterministic card builder
```

The sync process selects active `intrusion-set` objects, maps `uses` relationships to `attack-pattern` objects, and reads tactic phases from each technique's ATT&CK kill-chain metadata. Sector labels are included only when a group has a `targets` relationship to a STIX identity classified as a sector. The app links back to the official group and technique profiles for context.

The card deck is an exploration aid, not an attribution product, threat feed, or substitute for source validation. ATT&CK data and relationships change between releases; record the imported release when citing a view.

## License

No license is included yet. Public visibility on GitHub does not grant permission to redistribute or reuse this code. Review MITRE's current ATT&CK terms before redistributing generated data snapshots.

