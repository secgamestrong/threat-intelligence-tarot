import { mkdir, writeFile } from "node:fs/promises";

interface ExternalReference {
  source_name?: string;
  external_id?: string;
}

interface KillChainPhase {
  kill_chain_name?: string;
  phase_name?: string;
}

interface StixObject {
  id?: string;
  type?: string;
  name?: string;
  description?: string;
  aliases?: string[];
  external_references?: ExternalReference[];
  kill_chain_phases?: KillChainPhase[];
  x_mitre_platforms?: string[];
  x_mitre_shortname?: string;
  x_mitre_deprecated?: boolean;
  revoked?: boolean;
  source_ref?: string;
  target_ref?: string;
  relationship_type?: string;
  identity_class?: string;
}

interface Archetype {
  title: string;
  suit: string;
  rank: string;
  number: number;
}

const SUITS = ["Wands", "Cups", "Swords", "Pentacles"];
const RANKS = ["Ace", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Page", "Knight", "Queen", "King"];
const MAJOR_ARCANA = [
  "The Fool", "The Magician", "The High Priestess", "The Empress", "The Emperor", "The Hierophant",
  "The Lovers", "The Chariot", "Strength", "The Hermit", "Wheel of Fortune", "Justice", "The Hanged One",
  "Death", "Temperance", "The Devil", "The Tower", "The Star", "The Moon", "The Sun", "Judgement", "The World",
];

function archetypes(): Archetype[] {
  const major = MAJOR_ARCANA.map((title, index) => ({ title, suit: "Major Arcana", rank: String(index), number: index }));
  const minor = SUITS.flatMap((suit, suitIndex) => RANKS.map((rank, rankIndex) => ({
    title: `${rank} of ${suit}`,
    suit,
    rank,
    number: MAJOR_ARCANA.length + suitIndex * RANKS.length + rankIndex,
  })));
  return [...major, ...minor];
}

function externalId(object: StixObject): string | undefined {
  return object.external_references?.find((reference) => reference.source_name === "mitre-attack")?.external_id;
}

function markdownFree(value: string | undefined): string {
  return (value ?? "").replace(/\r/g, "").trim();
}

async function main() {
  const sourceUrl = process.env.ATTACK_STIX_URL ?? "https://raw.githubusercontent.com/mitre-attack/attack-stix-data/master/enterprise-attack/enterprise-attack.json";
  const response = await fetch(sourceUrl, { signal: AbortSignal.timeout(90_000) });
  if (!response.ok) throw new Error(`ATT&CK bundle request failed with HTTP ${response.status}.`);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > 100_000_000) throw new Error("ATT&CK bundle exceeded the 100 MB safety limit.");
  const bundle = JSON.parse(new TextDecoder().decode(bytes)) as { objects?: StixObject[] };
  if (!Array.isArray(bundle.objects)) throw new Error("The response was not a STIX bundle with an objects array.");

  const active = bundle.objects.filter((object) => !object.revoked && !object.x_mitre_deprecated);
  const groups = active.filter((object) => object.type === "intrusion-set" && object.id && object.name && externalId(object));
  const techniqueObjects = active.filter((object) => object.type === "attack-pattern" && object.id && object.name && externalId(object));
  const identities = new Map(active.filter((object) => object.type === "identity" && object.id).map((object) => [object.id!, object]));
  const groupById = new Map(groups.map((group) => [group.id!, group]));
  const techniqueById = new Map(techniqueObjects.map((technique) => [technique.id!, technique]));
  const usesByGroup = new Map<string, Set<string>>();
  const sectorsByGroup = new Map<string, Set<string>>();

  for (const relation of active.filter((object) => object.type === "relationship")) {
    if (!relation.source_ref || !relation.target_ref) continue;
    if (relation.relationship_type === "uses" && groupById.has(relation.source_ref) && techniqueById.has(relation.target_ref)) {
      const used = usesByGroup.get(relation.source_ref) ?? new Set<string>();
      used.add(relation.target_ref);
      usesByGroup.set(relation.source_ref, used);
    }
    if (relation.relationship_type === "targets" && groupById.has(relation.source_ref)) {
      const target = identities.get(relation.target_ref);
      if (target?.identity_class === "class" && target.name) {
        const sectors = sectorsByGroup.get(relation.source_ref) ?? new Set<string>();
        sectors.add(target.name);
        sectorsByGroup.set(relation.source_ref, sectors);
      }
    }
  }

  const taxonomy = new Map(active.filter((object) => object.type === "x-mitre-tactic" && object.x_mitre_shortname && object.name)
    .map((object) => [object.x_mitre_shortname!, object.name!]));
  const tactics = [...taxonomy.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([shortName, name]) => ({ shortName, name }));
  const orderedGroups = groups.toSorted((a, b) => (externalId(a) ?? "").localeCompare(externalId(b) ?? "", "en", { numeric: true }));
  const archetypeList = archetypes();
  if (orderedGroups.length < archetypeList.length) {
    throw new Error(`Only ${orderedGroups.length} active groups were found; all 78 tarot positions need a group.`);
  }

  const cards = archetypeList.map((archetype, index) => {
    const group = orderedGroups[index];
    const groupId = externalId(group)!;
    const usedIds = [...(usesByGroup.get(group.id!) ?? [])];
    const techniques = usedIds.map((id) => {
      const technique = techniqueById.get(id)!;
      const techniqueId = externalId(technique)!;
      const phaseNames = [...new Set((technique.kill_chain_phases ?? [])
        .filter((phase) => phase.kill_chain_name === "mitre-attack" && phase.phase_name)
        .map((phase) => phase.phase_name!))];
      return {
        id: techniqueId,
        name: technique.name!,
        tactics: phaseNames,
        platforms: [...new Set(technique.x_mitre_platforms ?? [])].sort(),
        url: `https://attack.mitre.org/techniques/${techniqueId.replace(".", "/")}/`,
      };
    }).sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));

    return {
      id: `${archetype.number.toString().padStart(2, "0")}-${groupId.toLowerCase()}`,
      number: archetype.number,
      title: archetype.title,
      suit: archetype.suit,
      rank: archetype.rank,
      groupId,
      group: group.name!,
      aliases: [...new Set(group.aliases ?? [])].filter((alias) => alias !== group.name).sort(),
      sectors: [...(sectorsByGroup.get(group.id!) ?? [])].sort(),
      description: markdownFree(group.description),
      groupUrl: `https://attack.mitre.org/groups/${groupId}/`,
      techniques,
    };
  });

  const releaseFromUrl = sourceUrl.match(/enterprise-attack-(\d+(?:\.\d+)?)\.json/i)?.[1];
  const output = {
    sourceUrl,
    sourceVersion: releaseFromUrl ? `Enterprise ATT&CK ${releaseFromUrl}` : "Latest Enterprise ATT&CK bundle",
    syncedAt: new Date().toISOString(),
    tactics: tactics.map((tactic) => tactic.shortName),
    tacticLabels: Object.fromEntries(tactics),
    cards,
  };
  await mkdir("data", { recursive: true });
  await writeFile("data/deck.json", `${JSON.stringify(output, null, 2)}\n`, "utf8");
  const techniqueCount = new Set(cards.flatMap((card) => card.techniques.map((technique) => technique.id))).size;
  const associationCount = cards.reduce((sum, card) => sum + card.techniques.length, 0);
  console.log(`Wrote ${cards.length} group cards, ${associationCount} group-technique relationships, and ${techniqueCount} unique techniques from ${output.sourceVersion}.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "ATT&CK synchronization failed.");
  process.exitCode = 1;
});

