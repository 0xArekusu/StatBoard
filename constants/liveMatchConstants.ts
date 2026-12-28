/**
 * Live Match Screen Constants
 *
 * Centralized constants, types, and enums for the LiveMatchScreen.
 */

// ===========================
// EVENT TYPES - DEPRECATED
// ===========================
// EventType has been removed. Use ActionType + specification + points instead.
// See ActionTypes.ts and actionConfig.ts for the new system.

// ===========================
// WORKFLOW STATES
// ===========================

/**
 * Workflow step states for the live match UI
 */
export enum WorkflowStep {
  IDLE = "IDLE",
  SELECT_PLAYER = "SELECT_PLAYER",
  SELECT_ACTION_FROM_COURT = "SELECT_ACTION_FROM_COURT",
  SUBSTITUTION = "SUBSTITUTION",
  SUGGEST_CHAIN = "SUGGEST_CHAIN",
  FOUL_CHAIN = "FOUL_CHAIN",
  SHOT_CHAIN = "SHOT_CHAIN",
}

// ===========================
// INTERFACES
// ===========================

/**
 * Match event displayed on court and in history
 */
export interface MatchEvent {
  id: string;
  action_type: string; // ActionType enum value
  specification?: string; // ShotSpecification, ReboundSpecification, etc.
  points?: number; // For shots: 1, 2, or 3
  playerId?: string;
  playerNumber?: number; // Player jersey number for display
  teamId: "HOME" | "AWAY";
  timestamp: number;
  description: string;
  coordinates?: { x: number; y: number };
  period_number?: number;
  time_in_period?: number;
  subPlayersOut?: string[];
  subPlayersIn?: string[];
}

/**
 * LiveMatchScreen route props
 */
export interface LiveMatchScreenProps {
  navigation: any;
  route: any;
}

/**
 * Pending event data during workflow
 */
export interface PendingEvent {
  action_type?: string; // ActionType enum value
  specification?: string;
  points?: number;
  coords?: { x: number; y: number };
  playerId?: string;
}

/**
 * Substitution selection state
 */
export interface SubstitutionSelection {
  out: string[];
  in: string[];
}

// ===========================
// TEAM IDENTIFIERS
// ===========================

/**
 * Team/Location identifiers for UI state (different from database Team enum)
 * Used for both team identification and match location
 */
export enum TeamId {
  HOME = "HOME",
  AWAY = "AWAY",
}

// ===========================
// VIEW MODES
// ===========================

/**
 * View modes for the main content area
 */
export enum ViewMode {
  GRID = "GRID",
  COURT = "COURT",
}

// ===========================
// FILTER MODES
// ===========================

/**
 * Filter modes for displaying events
 */
export enum FilterMode {
  ALL = "ALL",
  SHOOTING = "SHOOTING",
  REBOUNDS = "REBOUNDS",
  ASSISTS = "ASSISTS",
  FOULS = "FOULS",
  FOULS_DRAWN = "FOULS_DRAWN",
  TURNOVERS = "TURNOVERS",
  BLOCKS = "BLOCKS",
  STEALS = "STEALS",
}

/**
 * Team filter modes for filtering events by team
 */
export enum TeamFilterMode {
  ALL = "all",
  US = "us",
  THEM = "them",
}

// ===========================
// UI DISPLAY SETTINGS
// ===========================

// ===========================
// ACTION CHAIN
// ===========================

// ===========================
// FOUL CHAIN
// ===========================

/**
 * Context passed to ShotChainModal after a missed shot is finalized
 */
export interface ShotChainContext {
  shotPlayerId: string;
  shotPlayerNumber: number;
  shotTeamId: TeamId;
  coords?: { x: number; y: number };
}

/**
 * Context passed to FoulChainModal after a FOUL_DRAWN action is finalized
 */
export interface FoulChainContext {
  foulDrawnPlayerId: string;
  foulDrawnPlayerNumber: number;
  foulDrawnPlayerName: string;
  foulDrawnTeamId: TeamId;
  coords?: { x: number; y: number }; // raw SVG coords from court click
  mode?: "foul_drawn" | "foul_committed";
}

/**
 * A single suggestion proposed after an action is finalized
 */
export interface ChainSuggestion {
  label: string;
  action_type: string;
  specification?: string;
  teamTab: TeamId;
  teamLabel: string;
  excludePlayerIds?: string[];
  teamOnly?: boolean;
  autoTeamId?: TeamId; // when set, skip team selection and auto-assign to this team
}

/**
 * Context passed to the ActionChainModal after an action is finalized
 */
export interface ChainContext {
  triggerDescription: string;
  triggerActionType?: string;
  suggestions: ChainSuggestion[];
  inheritCoords?: { x: number; y: number };
}

// ===========================
// UI DISPLAY SETTINGS
// ===========================

/**
 * Duration (in milliseconds) to display a newly added marker on the court
 * when stats are hidden. This provides visual feedback to the user
 * about where they clicked before the marker disappears.
 */
export const TEMPORARY_MARKER_DISPLAY_DURATION = 500;

/**
 * Hauteur de la mini barre de score repliée en paysage téléphone.
 * Réservée en permanence dans le layout (que la barre soit repliée ou
 * déployée) pour que le terrain ne se redimensionne jamais quand on
 * déplie/replie la barre complète (qui s'affiche alors en overlay).
 */
export const MOBILE_LANDSCAPE_HEADER_RESERVED_HEIGHT = 40;

/** Steps (in seconds) offered to move the game clock forward. */
export const CLOCK_ADVANCE_STEPS = [1, 10, 30, 60] as const;

/** Smallest comfortable size for a tappable element, in dp. */
export const MIN_TOUCH_TARGET = 44;

/** Holding fast-forward skips this many seconds per tick (10x real time). */
export const FAST_FORWARD_STEP_SECONDS = 1;
export const FAST_FORWARD_TICK_MS = 100;

/** Diameter of the fast-forward button, in dp. */
export const FAST_FORWARD_BUTTON_SIZE = 24;
