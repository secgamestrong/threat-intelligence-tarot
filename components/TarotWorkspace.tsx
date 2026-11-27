"use client";

import { useEffect, useMemo, useState } from "react";
import { attackDeck, tarotCards, techniques, type TarotCard } from "@/lib/deck";

type View = "deck" | "daily" | "spread" | "compare" | "techniques";

const VIEWS: Array<{ id: View; label: string }> = [
  { id: "deck", label: "The deck" },
  { id: "daily", label: "Daily card" },
  { id: "spread", label: "Three-card spread" },
  { id: "compare", label: "Compare groups" },
  { id: "techniques", label: "Technique explorer" },
];

const spreadPositions = ["Adversary profile", "Observed behavior", "Defensive question"];

function escapeXml(value: string) {
  const entities: Record<string, string> = { "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" };
  return value.replace(/[<>&'\"]/g, (char) => entities[char]);
}

function cardMark(suit: string) {
  if (suit === "Wands") return "✦";
  if (suit === "Cups") return "◒";
  if (suit === "Swords") return "⌁";
  if (suit === "Pentacles") return "✺";
  return "✧";
}

function dateIndex(date: Date, length: number) {
  const stamp = `${date.getUTCFullYear()}-${date.getUTCMonth() + 1}-${date.getUTCDate()}`;
  let hash = 2166136261;
  for (const char of stamp) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) % length;
}

function saveFile(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

function exportCardSvg(card: TarotCard) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1080" viewBox="0 0 720 1080"><rect width="720" height="1080" rx="34" fill="#090d0f"/><rect x="20" y="20" width="680" height="1040" rx="26" fill="none" stroke="#2dd4bf" stroke-opacity=".48" stroke-width="2"/><text x="56" y="74" fill="#8ca5a7" font-family="monospace" font-size="20">${escapeXml(card.suit.toUpperCase())} · ${escapeXml(card.groupId)}</text><text x="360" y="275" text-anchor="middle" fill="#2dd4bf" font-size="164">${escapeXml(cardMark(card.suit))}</text><text x="360" y="370" text-anchor="middle" fill="#e2e8f0" font-family="Georgia,serif" font-size="44">${escapeXml(card.title)}</text><text x="360" y="474" text-anchor="middle" fill="#cbd5e1" font-family="Arial,sans-serif" font-size="34">${escapeXml(card.group)}</text><text x="360" y="532" text-anchor="middle" fill="#8ca5a7" font-family="monospace" font-size="20">${escapeXml(card.techniques.length.toString())} linked techniques</text><foreignObject x="70" y="610" width="580" height="330"><div xmlns="http://www.w3.org/1999/xhtml" style="font:22px/1.6 Arial,sans-serif;color:#b9c8ca">${escapeXml(card.description.slice(0, 420))}</div></foreignObject><text x="360" y="1012" text-anchor="middle" fill="#2dd4bf" font-family="monospace" font-size="16">THREAT INTELLIGENCE TAROT · MITRE ATT&amp;CK DATA</text></svg>`;
  saveFile(`${card.groupId.toLowerCase()}-tarot-card.svg`, svg, "image/svg+xml;charset=utf-8");
}

function exportNavigatorLayer(cards: TarotCard[]) {
  const entries = new Map<string, { techniqueID: string; tactic?: string; score: number; comment: string }>();
  for (const card of cards) {
    for (const technique of card.techniques) {
      const tactics = technique.tactics.length ? technique.tactics : [""];
      for (const tactic of tactics) {
        const key = `${technique.id}|${tactic}`;
        const current = entries.get(key);
        if (current) current.comment += `; ${card.group} (${card.groupId})`;
        else entries.set(key, {
          techniqueID: technique.id,
          ...(tactic ? { tactic } : {}),
          score: 75,
          comment: `Observed use by ${card.group} (${card.groupId})`,
        });
      }
    }
  }
  const layer = {
    name: "Threat Intelligence Tarot · observed group behavior",
    version: "2.2",
    domain: "mitre-enterprise",
    description: "Group-to-technique associations from the MITRE ATT&CK STIX bundle. A score of 75 is a display weight, not a risk or prevalence rating.",
    sorting: 2,
    techniques: [...entries.values()].sort((a, b) => a.techniqueID.localeCompare(b.techniqueID, "en", { numeric: true })),
  };
  saveFile("threat-intelligence-tarot-attack-layer.json", `${JSON.stringify(layer, null, 2)}\n`, "application/json");
}

function makeBrief(cards: TarotCard[], title: string) {
  const lines = [`# ${title}`, "", `Source release: ${attackDeck.sourceVersion}`, `Source bundle: ${attackDeck.sourceUrl}`, "", "> Tarot suits and positions are an editorial presentation layer. They do not classify an actor's capability, intent, prevalence, or risk.", ""];
  for (const card of cards) {
    lines.push(`## ${card.title} — ${card.group} (${card.groupId})`, "", card.groupUrl, "", card.description || "No description is included in the source bundle.", "");
    if (card.sectors.length) lines.push(`**Targeted sectors:** ${card.sectors.join(", ")}`, "");
    lines.push("**Observed techniques:**");
    for (const technique of card.techniques) lines.push(`- [${technique.id} ${technique.name}](${technique.url})${technique.tactics.length ? ` — ${technique.tactics.join(", ")}` : ""}`);
    if (card.techniques.length === 0) lines.push("- No group-to-technique relationships in this imported bundle.");
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

function playRevealTone() {
  const AudioContextConstructor = window.AudioContext;
  if (!AudioContextConstructor) return;
  const context = new AudioContextConstructor();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(392, context.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(587.33, context.currentTime + 0.16);
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.055, context.currentTime + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.22);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.24);
  oscillator.onended = () => void context.close();
}

export default function TarotWorkspace() {
  const [view, setView] = useState<View>("deck");
  const [query, setQuery] = useState("");
  const [suitFilter, setSuitFilter] = useState("all");
  const [tacticFilter, setTacticFilter] = useState("all");
  const [selected, setSelected] = useState<TarotCard | null>(null);
  const [spread, setSpread] = useState<TarotCard[]>([]);
  const [leftId, setLeftId] = useState(tarotCards[0]?.id ?? "");
  const [rightId, setRightId] = useState(tarotCards[1]?.id ?? tarotCards[0]?.id ?? "");
  const [techniqueQuery, setTechniqueQuery] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ids = (params.get("spread") ?? "").split(",").filter(Boolean);
    if (ids.length === 3) {
      const shared = ids.map((id) => tarotCards.find((card) => card.id === id)).filter((card): card is TarotCard => Boolean(card));
      if (shared.length === 3) {
        setSpread(shared);
        setView("spread");
      }
    }
    const compareIds = (params.get("compare") ?? "").split(",");
    if (compareIds.length === 2 && tarotCards.some((card) => card.id === compareIds[0]) && tarotCards.some((card) => card.id === compareIds[1])) {
      setLeftId(compareIds[0]);
      setRightId(compareIds[1]);
      setView("compare");
    }
  }, []);

  const suits = useMemo(() => [...new Set(tarotCards.map((card) => card.suit))], []);
  const dailyCard = tarotCards.length ? tarotCards[dateIndex(new Date(), tarotCards.length)] : null;
  const filteredCards = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return tarotCards.filter((card) => {
      const matchesSuit = suitFilter === "all" || card.suit === suitFilter;
      const matchesTactic = tacticFilter === "all" || card.techniques.some((technique) => technique.tactics.includes(tacticFilter));
      const haystack = [card.title, card.group, card.groupId, card.suit, card.description, ...card.aliases, ...card.sectors, ...card.techniques.flatMap((technique) => [technique.id, technique.name, ...technique.tactics])].join(" ").toLowerCase();
      return matchesSuit && matchesTactic && (!normalized || haystack.includes(normalized));
    });
  }, [query, suitFilter, tacticFilter]);

  const leftCard = tarotCards.find((card) => card.id === leftId) ?? tarotCards[0];
  const rightCard = tarotCards.find((card) => card.id === rightId) ?? tarotCards[1] ?? tarotCards[0];
  const sharedTechniqueIds = leftCard && rightCard
    ? new Set(leftCard.techniques.map((technique) => technique.id).filter((id) => rightCard.techniques.some((technique) => technique.id === id)))
    : new Set<string>();
  const filteredTechniques = useMemo(() => {
    const normalized = techniqueQuery.trim().toLowerCase();
    return techniques.filter((technique) => `${technique.id} ${technique.name} ${technique.tactics.join(" ")} ${technique.groups.join(" ")}`.toLowerCase().includes(normalized));
  }, [techniqueQuery]);
  const synced = tarotCards.length === 78;
  const uniqueTechniqueCount = techniques.length;
  const associationCount = tarotCards.reduce((sum, card) => sum + card.techniques.length, 0);
  const tacticName = (shortName: string) => attackDeck.tacticLabels?.[shortName] ?? shortName.replaceAll("-", " ");

  function updateShareUrl(key: "spread" | "compare", values: string[]) {
    const params = new URLSearchParams(window.location.search);
    params.set(key, values.join(","));
    window.history.replaceState({}, "", `${window.location.pathname}?${params.toString()}`);
  }

  function drawSpread() {
    if (tarotCards.length < 3) return;
    const pool = [...tarotCards];
    const hand: TarotCard[] = [];
    while (hand.length < 3) {
      const index = Math.floor(Math.random() * pool.length);
      hand.push(pool.splice(index, 1)[0]);
    }
    setSpread(hand);
    updateShareUrl("spread", hand.map((card) => card.id));
    setView("spread");
    if (soundEnabled) playRevealTone();
  }

  function chooseView(next: View) {
    setView(next);
    setSelected(null);
    if (next !== "spread" && next !== "compare") window.history.replaceState({}, "", window.location.pathname);
  }

  function shareCurrentUrl() {
    void navigator.clipboard.writeText(window.location.href).then(() => window.alert("Share link copied."));
  }

  const focusCard = dailyCard ?? tarotCards[0];

  return (
    <main className="app-shell">
      <header className="masthead">
        <a className="wordmark" href="#top" onClick={() => chooseView("deck")} aria-label="Threat Intelligence Tarot home"><span className="sigil">✧</span><span>THREAT INTELLIGENCE<br />TAROT</span></a>
        <div className="mast-meta"><span className="live-dot" />{synced ? attackDeck.sourceVersion : "DATASET NOT SYNCED"}</div>
      </header>

      <section className="intro" id="top">
        <div className="intro-copy">
          <p className="eyebrow">A field guide in 78 cards</p>
          <h1>Read the signal.<br /><em>See the pattern.</em></h1>
          <p className="lead">Adversary behavior is dense, technical, and easy to scroll past. This deck gives real ATT&CK groups and their documented techniques a memorable place to start exploring.</p>
          <p className="disclaimer">The tarot structure is a presentation motif. Every group, technique, and tactic comes from MITRE ATT&amp;CK; a card title does not imply a threat rating.</p>
          <div className="intro-actions"><button className="button primary" onClick={() => chooseView("deck")}>Explore the deck <span>↘</span></button><button className="button quiet" onClick={() => chooseView("techniques")}>Open technique index</button></div>
        </div>
        <div className="intro-orbit" aria-hidden="true"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit-core"><span>✧</span><small>ATT&amp;CK<br />MAPPED</small></div><i className="orbit-star star-a">✦</i><i className="orbit-star star-b">✣</i><i className="orbit-star star-c">✧</i></div>
        <div className="stats-row">
          <div><strong>{synced ? tarotCards.length : "—"}</strong><span>Adversary cards</span></div>
          <div><strong>{synced ? uniqueTechniqueCount : "—"}</strong><span>Technique IDs</span></div>
          <div><strong>{synced ? associationCount : "—"}</strong><span>Group / technique links</span></div>
          <div><strong>{synced ? attackDeck.tactics.length : "—"}</strong><span>ATT&amp;CK tactics</span></div>
        </div>
      </section>

      <nav className="view-tabs" aria-label="Intelligence tools">
        {VIEWS.map((item) => <button key={item.id} className={view === item.id ? "tab active" : "tab"} onClick={() => chooseView(item.id)}>{item.label}</button>)}
      </nav>

      {!synced ? (
        <section className="empty-state">
          <span className="empty-sigil">✧</span><p className="eyebrow">First run setup</p><h2>Import the official ATT&amp;CK bundle</h2>
          <p>The repository keeps the large MITRE STIX dataset out of the source tree. Run the sync command to generate the 78-card dataset locally.</p>
          <code>npm run sync:attack</code>
          <p className="source-note">Source: <a href={attackDeck.sourceUrl} target="_blank" rel="noreferrer">MITRE ATT&amp;CK STIX data</a>. The generated metrics below the hero populate from that release.</p>
        </section>
      ) : (
        <>
          <div className="toolrail">
            <div className="dataset-note"><span className="live-dot" />Imported {attackDeck.sourceVersion} · {attackDeck.syncedAt ? new Date(attackDeck.syncedAt).toLocaleDateString() : "unknown date"}</div>
            <div className="rail-actions"><button className={soundEnabled ? "mini-button selected" : "mini-button"} onClick={() => setSoundEnabled((value) => !value)} aria-pressed={soundEnabled}>Sound {soundEnabled ? "on" : "off"}</button><button className="mini-button" onClick={() => exportNavigator(view === "deck" ? filteredCards : view === "spread" ? spread : tarotCards)}>Export Navigator layer</button></div>
          </div>

          {view === "deck" && (
            <section className="workspace">
              <div className="section-heading"><div><p className="eyebrow">78 positions · 78 documented groups</p><h2>The deck</h2><p>Choose a card to inspect its aliases, target sectors, techniques, and tactics.</p></div><button className="text-button" onClick={() => chooseView("daily")}>Draw today's card <span>↗</span></button></div>
              <div className="filters"><label className="searchbox"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search groups, aliases, sectors, techniques…" /></label><label className="filter-select"><span>Suit</span><select value={suitFilter} onChange={(event) => setSuitFilter(event.target.value)}><option value="all">All suits</option>{suits.map((suit) => <option key={suit}>{suit}</option>)}</select></label><label className="filter-select"><span>Tactic</span><select value={tacticFilter} onChange={(event) => setTacticFilter(event.target.value)}><option value="all">All tactics</option>{attackDeck.tactics.map((tactic) => <option key={tactic} value={tactic}>{tacticName(tactic)}</option>)}</select></label><span className="result-count">{filteredCards.length} cards</span></div>
              <div className="card-grid">{filteredCards.map((card) => <TarotTile key={card.id} card={card} onOpen={() => setSelected(card)} />)}</div>
              {filteredCards.length === 0 && <div className="no-results">No cards match the current filters.</div>}
            </section>
          )}

          {view === "daily" && dailyCard && (
            <section className="workspace daily-view">
              <div className="section-heading"><div><p className="eyebrow">A new draw each UTC day</p><h2>Today's card</h2><p>{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })} · one group to explore</p></div><button className="text-button" onClick={() => setSelected(dailyCard)}>Read the field note <span>↗</span></button></div>
              <div className="daily-feature"><TarotTile card={dailyCard} onOpen={() => setSelected(dailyCard)} large /><div className="daily-note"><span className="daily-index">DAILY DRAW · {String(dailyCard.number + 1).padStart(2, "0")} / 78</span><h3>{dailyCard.group}</h3><p className="group-id">{dailyCard.groupId} · {dailyCard.suit}</p><p>{dailyCard.description || "No description is included in this source release."}</p><div className="tag-row">{dailyCard.sectors.slice(0, 5).map((sector) => <span className="tag" key={sector}>{sector}</span>)}</div><button className="button primary" onClick={() => setSelected(dailyCard)}>Open full profile</button></div></div>
            </section>
          )}

          {view === "spread" && (
            <section className="workspace">
              <div className="section-heading"><div><p className="eyebrow">Three cards · three angles</p><h2>Adversary spread</h2><p>A structured way to move from group identity to observed behavior and a defensive question.</p></div><div className="button-row"><button className="button secondary" disabled={spread.length !== 3} onClick={shareCurrentUrl}>Copy share link</button><button className="button primary" onClick={drawSpread}>Draw three cards</button></div></div>
              {spread.length === 3 ? <div className="spread-grid">{spread.map((card, index) => <div className="spread-position" key={card.id}><span>{String(index + 1).padStart(2, "0")} / {spreadPositions[index]}</span><TarotTile card={card} onOpen={() => setSelected(card)} /><p>{index === 0 ? `Start with ${card.group}'s aliases and profile.` : index === 1 ? `Review ${card.techniques.length} linked technique records.` : `Use ${card.groupId} as a prompt for a defensive coverage review.`}</p></div>)}</div> : <div className="empty-state compact"><p className="eyebrow">No cards drawn</p><h2>Begin a three-card spread</h2><p>Three groups are drawn without replacement from the imported 78-card deck.</p><button className="button primary" onClick={drawSpread}>Draw three cards</button></div>}
              {spread.length === 3 && <button className="text-button export-brief" onClick={() => saveFile("threat-intelligence-tarot-spread.md", makeBrief(spread, "Threat Intelligence Tarot · Three-card spread"), "text/markdown;charset=utf-8")}>Download Markdown field note <span>↓</span></button>}
            </section>
          )}

          {view === "compare" && leftCard && rightCard && (
            <section className="workspace">
              <div className="section-heading"><div><p className="eyebrow">Behavior side by side</p><h2>Compare groups</h2><p>Compare documented technique coverage from the same imported ATT&amp;CK release.</p></div><button className="mini-button" onClick={() => { updateShareUrl("compare", [leftId, rightId]); void navigator.clipboard.writeText(window.location.href).then(() => window.alert("Comparison link copied.")); }}>Copy comparison link</button></div>
              <div className="compare-selectors"><label><span>Group A</span><select value={leftId} onChange={(event) => setLeftId(event.target.value)}>{tarotCards.map((card) => <option key={card.id} value={card.id}>{card.group} · {card.groupId}</option>)}</select></label><span className="versus">VS</span><label><span>Group B</span><select value={rightId} onChange={(event) => setRightId(event.target.value)}>{tarotCards.map((card) => <option key={card.id} value={card.id}>{card.group} · {card.groupId}</option>)}</select></label></div>
              <div className="compare-grid"><CompareCard card={leftCard} shared={sharedTechniqueIds} onOpen={() => setSelected(leftCard)} /><div className="overlap"><strong>{sharedTechniqueIds.size}</strong><span>shared technique IDs</span><i>↔</i></div><CompareCard card={rightCard} shared={sharedTechniqueIds} onOpen={() => setSelected(rightCard)} /></div>
              <div className="comparison-note"><strong>Reading this comparison</strong><p>ATT&amp;CK records techniques associated with observed group behavior. More linked techniques do not mean greater capability, frequency, or risk. Use the source links and context before drawing conclusions.</p></div>
            </section>
          )}

          {view === "techniques" && (
            <section className="workspace">
              <div className="section-heading"><div><p className="eyebrow">Technique index · {uniqueTechniqueCount} unique IDs</p><h2>Explore behavior</h2><p>Search technique names, IDs, tactics, and linked groups.</p></div><button className="mini-button" onClick={() => exportNavigator(tarotCards)}>Download Navigator layer</button></div>
              <label className="searchbox technique-search"><span>⌕</span><input value={techniqueQuery} onChange={(event) => setTechniqueQuery(event.target.value)} placeholder="Search technique or group…" /></label>
              <div className="table-wrap"><table className="technique-table"><thead><tr><th>ATT&amp;CK ID</th><th>Technique</th><th>Tactic</th><th>Linked groups</th><th>Platforms</th></tr></thead><tbody>{filteredTechniques.map((technique) => <tr key={technique.id}><td><a className="tech-id" href={technique.url} target="_blank" rel="noreferrer">{technique.id} ↗</a></td><td>{technique.name}</td><td>{technique.tactics.map(tacticName).join(", ") || "—"}</td><td>{technique.groups.map((group) => <span className="group-chip" key={group}>{group}</span>)}</td><td>{technique.platforms.join(", ") || "—"}</td></tr>)}</tbody></table></div>
              {filteredTechniques.length === 0 && <div className="no-results">No techniques match your search.</div>}
            </section>
          )}
        </>
      )}

      <section className="method-note"><div><p className="eyebrow">Source &amp; method</p><h2>Evidence first, symbolism second.</h2></div><p>Intrusion sets, group-to-technique relationships, tactic labels, and sector targets are imported from MITRE ATT&amp;CK's official STIX bundle. Tarot suits and positions are assigned deterministically by ATT&amp;CK group ID for navigation only. They do not claim an analytic relationship between a group and its card archetype.</p><a href="https://attack.mitre.org/" target="_blank" rel="noreferrer">MITRE ATT&amp;CK <span>↗</span></a></section>

      <footer className="page-footer"><span>THREAT INTELLIGENCE TAROT</span><span>Independent visualization · not affiliated with MITRE</span><span>Source release: {attackDeck.sourceVersion}</span></footer>

      {selected && <CardDialog card={selected} onClose={() => setSelected(null)} onExport={() => exportCardSvg(selected)} onBrief={() => saveFile(`${selected.groupId.toLowerCase()}-field-note.md`, makeBrief([selected], `Field note · ${selected.group}`), "text/markdown;charset=utf-8")} />}
      {focusCard && <span className="sr-only" aria-live="polite">Daily card: {focusCard.group}</span>}
    </main>
  );
}

function TarotTile({ card, onOpen, large = false }: { card: TarotCard; onOpen: () => void; large?: boolean }) {
  return (
    <button className={`tarot-tile ${large ? "large" : ""}`} onClick={onOpen} aria-label={`Open ${card.title}, ${card.group}`}>
      <span className="tile-number">{String(card.number + 1).padStart(2, "0")}</span><span className="tile-symbol">{cardMark(card.suit)}</span><span className="tile-suit">{card.suit}</span><strong>{card.title}</strong><span className="tile-rule" /><span className="tile-group">{card.group}</span><span className="tile-id">{card.groupId} · {card.techniques.length} TTP links</span>
    </button>
  );
}

function CompareCard({ card, shared, onOpen }: { card: TarotCard; shared: Set<string>; onOpen: () => void }) {
  const tacticCount = new Set(card.techniques.flatMap((technique) => technique.tactics)).size;
  return <article className="compare-card"><div className="compare-title"><div><span className="eyebrow">{card.groupId} · {card.suit}</span><h3>{card.group}</h3></div><button className="text-button" onClick={onOpen}>Profile ↗</button></div><p>{card.description || "No description in source bundle."}</p><div className="compare-metrics"><div><strong>{card.techniques.length}</strong><span>technique IDs</span></div><div><strong>{tacticCount}</strong><span>tactics represented</span></div><div><strong>{card.sectors.length}</strong><span>target sectors</span></div></div><div className="compare-tags">{card.techniques.map((technique) => <a key={technique.id} className={shared.has(technique.id) ? "compare-tag shared" : "compare-tag"} href={technique.url} target="_blank" rel="noreferrer" title={technique.name}>{technique.id}</a>)}</div></article>;
}

function CardDialog({ card, onClose, onExport, onBrief }: { card: TarotCard; onClose: () => void; onExport: () => void; onBrief: () => void }) {
  const tacticCounts = new Map<string, number>();
  for (const technique of card.techniques) for (const tactic of technique.tactics) tacticCounts.set(tactic, (tacticCounts.get(tactic) ?? 0) + 1);
  const labels = attackDeck.tacticLabels ?? {};
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="card-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <button className="dialog-close" onClick={onClose} aria-label="Close card detail">×</button>
        <div className="dialog-head"><div className="dialog-card-mark">{cardMark(card.suit)}</div><div><p className="eyebrow">{card.suit} · {card.groupId}</p><h2 id="dialog-title">{card.group}</h2><a href={card.groupUrl} target="_blank" rel="noreferrer">Official ATT&amp;CK group profile ↗</a></div></div>
        <div className="dialog-content"><p className="dialog-description">{card.description || "No description is included in this source release."}</p>
          <div className="dialog-section"><h3>Also known as</h3><p>{card.aliases.length ? card.aliases.join(" · ") : "No aliases listed."}</p></div>
          <div className="dialog-section"><h3>Targeted sectors</h3>{card.sectors.length ? <div className="tag-row">{card.sectors.map((sector) => <span className="tag" key={sector}>{sector}</span>)}</div> : <p>No target-sector relationships in this source bundle.</p>}</div>
          <div className="dialog-section"><h3>Technique profile <span>{card.techniques.length} records</span></h3><div className="tactic-bars">{[...tacticCounts.entries()].sort((a, b) => b[1] - a[1]).map(([tactic, count]) => <div className="tactic-row" key={tactic}><span>{labels[tactic] ?? tactic.replaceAll("-", " ")}</span><i><b style={{ width: `${Math.max(8, (count / Math.max(1, card.techniques.length)) * 100)}%` }} /></i><strong>{count}</strong></div>)}</div><div className="dialog-techniques">{card.techniques.map((technique) => <a key={technique.id} href={technique.url} target="_blank" rel="noreferrer"><strong>{technique.id}</strong><span>{technique.name}</span><small>{technique.tactics.map((tactic) => labels[tactic] ?? tactic).join(" · ")}</small></a>)}</div></div>
        </div>
        <div className="dialog-actions"><button className="button secondary" onClick={onBrief}>Download Markdown brief</button><button className="button primary" onClick={onExport}>Download card SVG</button></div>
      </section>
    </div>
  );
}

