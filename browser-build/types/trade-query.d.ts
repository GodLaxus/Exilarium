/** Type contracts for the browser's offline Trade build. Pending fields have no outbound wire IDs. */
export type PrefillTradeCurrency = 'equivalent' | 'exalted' | 'chaos' | 'divine';
/** Draft-only currencies are never passed as wire IDs by a prefilled link. */
export type TradeCurrency = PrefillTradeCurrency | 'exalted-or-divine' | 'augmentation' | 'transmutation' | 'regal' | 'vaal' | 'alchemy';
export type TradeRollSource = 'explicit' | 'implicit' | 'fractured' | 'crafted';
export interface NormalizedTradeRoll {
  label: string; values: number[]; template: string; source: TradeRollSource | null; socketed: boolean;
}
export interface TradeBuyoutChoice { key: TradeCurrency; label: string; prefill: boolean }
export type TradeMode = 'upgrade' | 'compare';
export type TradeRarity = 'Any' | 'Rare' | 'Magic' | 'Normal' | 'Unique';
export type TradeSection = 'Item' | 'Equipment' | 'Requirements' | 'Trade' | 'Miscellaneous' | 'Endgame' | 'Types';
export type FieldReadiness = 'available' | 'manual_only';
export type TradeOption = number | string;
export type TradeGroupType = 'and' | 'or' | 'count';
export type TradeStatId = `${string}.${string}`;
export type TradeDisclosureKey = 'type_filters' | 'equipment_filters' | 'req_filters' | 'endgame_filters' | 'misc_filters' | 'trade_filters' | 'stats';
export interface TradeDisclosure { key: TradeDisclosureKey; title: string; open: boolean; count: number; hint?: string; unavailable?: boolean }
export type StatMatch = { state: 'verified_id'; label: string; key: string; id: TradeStatId; source: string; original: number } | { state: 'unmapped' | 'manual_only'; label: string };
export interface ExcludedStat { state: 'unmapped' | 'manual_only'; label: string; reason: string }
export interface Bounds { min?: number | null; max?: number | null }
export interface StatGroup { id: string; type: TradeGroupType; min?: number | null; max?: number | null; disabled?: boolean }
interface TradeRow extends Bounds { key: string; label: string; original?: number | null; lock?: boolean }
export interface EquipmentRow extends TradeRow { kind: 'equipment'; id: 'edps' | 'ev' | 'es' | 'ar' | 'block'; group?: never; option?: never }
export interface StatRow extends TradeRow { kind: 'stat'; id: TradeStatId; group?: string | null; option?: TradeOption | null }
export type TradeStatRow = EquipmentRow | StatRow;
export interface TradeDraft {
  league: string; category: string; mode?: TradeMode; base?: string; referenceBase?: string; uniqueName?: string;
  availability?: 'available' | 'securable'; rarity?: TradeRarity; corrupt?: 'Any' | 'No' | 'Yes'; level?: number | null; reqMin?: number | null;
  budget?: number | null; buyoutMin?: number | null; budgetUnit?: 'native'; priceCurrency?: TradeCurrency;
  priceRate?: number | null; legacyReview?: boolean;
  listingCap?: (Bounds & { currency: TradeCurrency }) | null;
  pdps?: number | null; crit?: number | null; aps?: number | null;
  max?: { pdps?: number | null; crit?: number | null; aps?: number | null };
  statRows?: TradeStatRow[]; statGroups?: StatGroup[]; extraBounds?: Record<string, Bounds> | null;
  manual?: string[];
  /** Indices of confirmed unmapped item rolls within manual. */
  unmappedManual?: number[];
}
export interface TradeFieldDescriptor {
  key: string; label: string; section: TradeSection; kind: 'select' | 'text' | 'number' | 'range';
  state: FieldReadiness; storage: string; evidence: 'existing-offline-wire' | 'needs-first-party-review';
  wire?: EquipmentRow['id'];
}
export interface TradeGroupDescriptor { type: TradeGroupType; label: string; state: FieldReadiness }
export type WireValue = { min?: number; max?: number; option?: TradeOption };
export interface WireStat { id: TradeStatId; value?: WireValue }
export type WireStatGroup =
  | { type: 'and'; filters: WireStat[] }
  | { type: 'count'; value: { min?: number; max?: number }; filters: WireStat[] };
export interface TradeWireQuery {
  status: { option: 'available' | 'securable' };
  type?: string; name?: string;
  stats: WireStatGroup[];
  filters: Partial<Record<'type_filters' | 'misc_filters' | 'req_filters' | 'trade_filters' | 'equipment_filters', { filters: Record<string, WireValue> }>>;
}
export interface QueryPlan {
  query: TradeWireQuery;
  /** Actual serialized constraints: status/name/base, one per property or bound pair, and one per included stat. */
  count: number;
  excluded: string[]; omitted: string[];
  unmappedRolls: string[]; otherExcluded: string[];
  groupIssues: { id: string; type: TradeGroupType; reason: string }[];
}
export interface TradeCore {
  readonly buyoutCatalog: readonly Readonly<TradeBuyoutChoice>[];
  canPrefillPrice(key: TradeCurrency): key is PrefillTradeCurrency;
  normalizeTradeRoll(line: string, source?: TradeRollSource | null): NormalizedTradeRoll;
  readonly tradeFields: readonly Readonly<TradeFieldDescriptor>[];
  readonly statGroupKinds: readonly Readonly<TradeGroupDescriptor>[];
  extraFieldAvailable(field: TradeFieldDescriptor | undefined, category: string): boolean;
  recognizeRoll(line: string, source: string | null, category: string): StatMatch;
  validate(f: TradeDraft, options?: { draft?: boolean }): TradeDraft;
  queryPlan(f: TradeDraft): QueryPlan;
  query(f: TradeDraft): TradeWireQuery;
}
