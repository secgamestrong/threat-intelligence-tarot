import deckJson from "@/data/deck.json";

export interface AttackTechnique {
  id: string;
  name: string;
  tactics: string[];
  platforms: string[];
  url: string;
}

export interface TarotCard {
  id: string;
  number: number;
  title: string;
  suit: string;
  rank: string;
  groupId: string;
  group: string;
  aliases: string[];
  sectors: string[];
  description: string;
  groupUrl: string;
  techniques: AttackTechnique[];
}

export interface AttackDeck {
  sourceUrl: string;
  sourceVersion: string;
  syncedAt: string | null;
  tactics: string[];
  tacticLabels?: Record<string, string>;
  cards: TarotCard[];
}

export const attackDeck = deckJson as AttackDeck;
export const tarotCards = attackDeck.cards;

const techniqueIndex = new Map<string, AttackTechnique & { groups: string[] }>();
for (const card of tarotCards) {
  for (const technique of card.techniques) {
    const current = techniqueIndex.get(technique.id);
    if (current) current.groups.push(card.group);
    else techniqueIndex.set(technique.id, { ...technique, groups: [card.group] });
  }
}

export const techniques = [...techniqueIndex.values()].sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));

