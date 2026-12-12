// Types for contracts/API_V2.md and the API in api/main.py. Only add fields, never rename or remove.

export type StationKey = "ISB" | "LHR" | "KHI";
export type BehaviourKey = "B0" | "B1" | "B2" | "B3";
export type Mode = "new_build" | "retrofit";
export type Facing = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";
export type Confidence = "high" | "medium" | "lower";
export type WindowRatio = 0.15 | 0.25 | 0.4;

export interface Meta {
  api_version: string;
  stations: { key: StationKey; name: string; lat: number; lon: number }[];
  behaviours: { key: BehaviourKey; name: string; name_ur: string | null }[];
  options: { key: string; group: string; name: string; name_ur: string | null }[];
  defaults: {
    tariff_pkr_per_kwh_ASSUMPTION: number;
    buyback_pkr_per_kwh_ASSUMPTION: number | null;
    cop_cool_ASSUMPTION: number;
    tariff_escalation_pct_ASSUMPTION: number;
    discount_rate_pct_ASSUMPTION: number;
  };
  price_provenance: Record<string, string>;
  floor_area_m2?: number;
  rates_pkr_per_m2_ASSUMPTION?: Record<string, number>;
  weather?: { source: string; period: string };
  /** Inverter AC upgrade the optimiser can add when `include_ac_choice` is sent. */
  ac_upgrade?: {
    inverter_cop_ASSUMPTION: number;
    units_by_behaviour: Record<BehaviourKey, number>;
    unit_price_pkr_ASSUMPTION: Record<Mode, number>;
  };
  /** Rooftop solar sizes the optimiser can add when `include_pv` is sent. */
  solar?: {
    sizes_kwp: number[];
    price_pkr_per_kwp_ASSUMPTION: number;
    yield_kwh_per_year_SIMULATED: Record<StationKey, Record<string, number>>;
    weather: { source: string; period: string };
  };
  weather_by_behaviour?: Record<BehaviourKey, { source: string; period: string }>;
  disclaimer: string;
}

export interface RecommendRequest {
  station: StationKey;
  behaviour: BehaviourKey;
  budget_pkr: number;
  mode?: Mode;
  plot_facing?: Facing | null;
  current_wwr?: number | null;
  include_ac_choice?: boolean;
  include_pv?: boolean;
  /** Units used over the last 12 months, from the family's bill; matches the typical house to it. */
  bill_yearly_kwh?: number | null;
  tariff_pkr_per_kwh?: number | null;
  buyback_pkr_per_kwh?: number | null;
  cop_cool?: number | null;
  tariff_escalation_pct?: number | null;
  discount_rate_pct?: number | null;
  method?: "cpsat" | "exhaustive" | "greedy" | "rules";
  objective?: "annual_net_cost" | "grid_kwh";
}

/** The request as the server echoes it back, with its defaults filled in. */
export type ResolvedInputs = Required<
  Omit<RecommendRequest, "plot_facing" | "current_wwr" | "buyback_pkr_per_kwh" | "bill_yearly_kwh">
> & {
  plot_facing: Facing | null;
  current_wwr: number | null;
  buyback_pkr_per_kwh: number | null;
  bill_yearly_kwh: number | null;
  tariff_pkr_per_kwh: number;
  cop_cool: number;
};

export interface SavingRange {
  p10: number;
  p50: number;
  p90: number;
}

export interface DesignOptions {
  orientation: Facing;
  wwr: number;
  overhang: string;
  wall: string;
  roof: string;
  glazing: string;
}

export interface DesignCard {
  design_key: string;
  mode: Mode;
  options: DesignOptions;
  option_names: string[];
  annual_kwh_SIMULATED: number;
  annual_bill_pkr_ASSUMPTION: number;
  saving_pct_SIMULATED: number;
  saving_range_pct_SIMULATED: SavingRange | null;
  confidence: Confidence;
  saving_pct_eplus_BENCHMARK: number | null;
  incremental_cost_pkr_ASSUMPTION: number;
  spend_breakdown: { item: string; cost_pkr_ASSUMPTION: number }[] | null;
  payback_years_ASSUMPTION: number | null;
  npv_10y_pkr_ASSUMPTION: number | null;
  /** Upgrade cost plus 10 years of bills: what the optimiser minimises within the budget. */
  ten_year_cost_pkr_ASSUMPTION: number;
  peak_cooling_kw_SIMULATED: number | null;
  suggested_ac_tons_SIMULATED: number | null;
  heat_resilience: {
    window: [number, number];
    hours_above_35c_SIMULATED: number;
    reference_hours_above_35c_SIMULATED: number;
    note: string;
  } | null;
  /** Set whenever the request had `include_ac_choice`. */
  ac: {
    choice: "keep_existing" | "inverter_upgrade";
    cop_ASSUMPTION: number;
    cost_pkr_ASSUMPTION: number;
    units: number;
  } | null;
  /** Set only when the design has rooftop solar. */
  pv: {
    kwp: number;
    cost_pkr_ASSUMPTION: number;
    yield_kwh_SIMULATED: number;
    self_use_kwh_SIMULATED: number;
    export_kwh_SIMULATED: number;
    buyback_pkr_per_kwh_ASSUMPTION: number;
    note: string;
  } | null;
  reference: Reference;
}

export interface Reference {
  design_key: string;
  annual_kwh_SIMULATED: number;
}

export interface RecommendResponse {
  api_version: string;
  inputs: ResolvedInputs;
  recommended: DesignCard;
  alternatives: DesignCard[];
  reference: Reference;
  conventional_rules_result: DesignCard | null;
  next_100k: {
    adds: string[];
    /** Options the bigger-budget plan removes; the cost is the net difference of the swap. */
    drops: string[];
    extra_saving_pct_SIMULATED: number;
    extra_cost_pkr_ASSUMPTION: number;
    extra_saving_pkr_per_year_ASSUMPTION: number;
  } | null;
  /** How the typical house was matched to the family's bill; null without `bill_yearly_kwh`. */
  calibration: Calibration | null;
  disclaimer: string;
}

export interface Calibration {
  bill_yearly_kwh: number;
  model_yearly_kwh_SIMULATED: number;
  ac_factor: number;
  other_factor: number;
  method: "ac_use" | "whole_house";
  note: string;
}

export interface CompareCitiesResponse {
  api_version: string;
  plans: RecommendResponse[];
  ranked_by: string;
}

export interface RevisionRequest extends RecommendRequest {
  accepted_design_key: string;
  requested_wwr: WindowRatio;
  max_bill_increase_pkr?: number | null;
  max_bill_increase_pct?: number | null;
}

export interface RevisionResponse {
  accepted: DesignCard;
  proposed: DesignCard;
  bill_delta_pkr_ASSUMPTION: number;
  bill_delta_pct_ASSUMPTION: number | null;
}

export interface ParetoPoint {
  design_key: string;
  incremental_cost_pkr_ASSUMPTION: number;
  annual_kwh_SIMULATED: number;
  /** Grid units × price − exported units × buyback. */
  annual_bill_pkr_ASSUMPTION?: number;
}

export interface ParetoResponse {
  api_version: string;
  /** The lowest bill for each amount spent. */
  points: ParetoPoint[];
  /** Every design in the catalogue for these inputs. */
  designs?: ParetoPoint[];
}

export type NeedField = "station" | "behaviour" | "budget_pkr" | "plot_facing" | "current_wwr";

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

/** The plan the conversation is working on; sent back each turn so the server stays stateless. */
export interface ChatPlan {
  inputs: RecommendRequest;
  design_key: string;
}

export interface ChatRequest {
  session_id: string | null;
  message: string;
  locale: "en" | "ur";
  history?: ChatTurn[];
  plan?: ChatPlan | null;
}

export interface DesignChange {
  before: DesignCard;
  after: DesignCard;
  bill_delta_pkr_ASSUMPTION: number;
  cost_delta_pkr_ASSUMPTION: number;
  within_budget: boolean;
}

export interface ChatResponse {
  session_id: string;
  reply: string;
  tool_calls: { name: string; args: Record<string, unknown> }[];
  recommendation: RecommendResponse | null;
  design_change: DesignChange | null;
  plan: ChatPlan | null;
  needs: NeedField[];
  grounding_ok: boolean;
  /** How many numbers the reply contains; the check mark only shows when there were some. */
  numbers_checked: number;
  model: string;
}

export interface BillRequest {
  image_base64: string;
  mime_type: "image/jpeg" | "image/png" | "image/webp";
}

/** What Gemini read off a photo of an electricity bill; the website asks the family to confirm it. */
export interface BillReading {
  is_electricity_bill: boolean;
  company: string | null;
  bill_month: string | null;
  units_kwh: number | null;
  amount_due_pkr: number | null;
  /** Amount payable ÷ units, taxes included. */
  rate_pkr_per_kwh: number | null;
  rate_plausible: boolean;
  history: { month: string | null; units_kwh: number; bill_pkr: number | null }[];
  /** Sum of the bill's 12-month history; null without a full year. */
  yearly_units_kwh: number | null;
  problem: string | null;
  model: string;
}
