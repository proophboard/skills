/**
 * prooph board plugin API (apiVersion 1).
 *
 * Available as `window.pb` inside a ```plugin block. Plugins run in a sandboxed
 * iframe (no same-origin); everything below is mediated by the host.
 *
 * Declare what you need in the block source:
 *   <!-- @permissions storage model.read model.write -->
 *   <!-- @theme -->
 */
export {};

declare global {
  interface Window {
    pb: Pb;
  }
}

export interface Pb {
  readonly apiVersion: 1;
  /** Resolves (with `pb`) once the host handshake is done. Await it before using storage/model. */
  readonly ready: Promise<Pb>;
  /** True when the surface or workspace is read-only: storage and model writes are rejected. */
  readonly readOnly: boolean;
  readonly context: PbContext;
  readonly storage: PbStorage;
  readonly theme: PbTheme;
  readonly ui: PbUi;
  /** Only the methods allowed by your @permissions are present. */
  readonly model: PbModel;
  /** Reactive selection model. Present with `model.read`. */
  readonly selection: PbSelection;
}

/** Selected items of one side (primary canvas selection or SideBySide). Multi-select aware. */
export interface PbSelectionSet {
  /** Chapter the items belong to, null when nothing is selected. */
  chapterId: string | null;
  elementIds: string[];
  sliceIds: string[];
  laneIds: string[];
  cells: { laneId: string; sliceId: string }[];
}

export interface PbSelectionSnapshot {
  /** The chapter that is open on the canvas right now. */
  chapterId: string | null;
  /** The milestone open in the milestone sidebar, or null. */
  milestoneId: string | null;
  primary: PbSelectionSet;
  /** The SideBySide sidebar. Empty sets when it is not used. */
  secondary: PbSelectionSet;
}

export interface PbSelection {
  get(): Promise<PbSelectionSnapshot>;
  /**
   * Called with the full snapshot on every real change (coalesced ~50 ms, never on subscribe).
   * Call `get()` once for the initial value. Returns an unsubscribe function.
   */
  subscribe(cb: (selection: PbSelectionSnapshot) => void): () => void;
}

/**
 * Where the plugin sits. A plugin is never reloaded when this changes. A surface that stays open (e.g. the
 * element details sidebar) can switch to another element/slice: `pb.context` and `pb.storage.get()` then hold
 * the new values and `pb.onContextChange` fires. Use `pb.selection` for what is selected on the canvas.
 */
export interface PbContext {
  workspaceId?: string;
  /** Not set in custom sidebars: read `pb.selection` instead. */
  chapterId?: string;
  sliceId?: string;
  elementId?: string;
  /** Set for plugins in a milestone description (milestone sidebar / Milestones page). */
  milestoneId?: string;
  /** e.g. 'element-details' | 'slice-details' | 'lane-details' | 'element-description' | 'markdown-editor' | 'milestone-description' | 'custom-sidebar' */
  surface: string;
  fullscreen?: boolean;
}

/** One JSON object per plugin instance, embedded in the block. Max 64 KB. Needs `storage`. */
export interface PbStorage {
  /** Copy of the current state (`{}` when empty). */
  get(): Record<string, unknown>;
  /** Replace the state. Persisted debounced (500 ms). Rejects with PluginStorageLimitError / PluginReadOnlyError. */
  set(state: Record<string, unknown>): Promise<void>;
  update(fn: (current: Record<string, unknown>) => Record<string, unknown>): Promise<void>;
}

export interface PbThemeTokens {
  mode: 'light' | 'dark';
  /** CSS colors, e.g. "hsl(220 10% 90%)" */
  background?: string;
  foreground?: string;
  primary?: string;
  [token: string]: string | undefined;
}

export interface PbTheme {
  get(): PbThemeTokens;
  onChange(cb: (tokens: PbThemeTokens) => void): () => void;
  /**
   * Inject --pb-* CSS variables and helper classes
   * (.pb-card .pb-btn .pb-btn-primary .pb-input .pb-table .pb-badge .pb-muted).
   * Same as the `<!-- @theme -->` directive.
   */
  apply(): void;
}

export interface PbUi {
  /**
   * Fixed height in px (40..1200), 'auto' to follow the content (default), or 'fill' to take the
   * remaining height of a custom sidebar (same as `<!-- @height fill -->`; falls back to 'auto' elsewhere).
   */
  setHeight(height: number | 'auto' | 'fill'): Promise<void>;
  openFullscreen(): Promise<void>;
  readonly isFullscreen: boolean;
}

export type ElementType = 'command' | 'event' | 'information' | 'automation' | 'hotspot' | 'ui';
export type SliceStatus = 'draft' | 'planned' | 'in-progress' | 'blocked' | 'ready' | 'reviewed' | 'deployed';

export interface CommentDTO { id: string; text: string; author: string; createdAt: number; isTask: boolean }
export interface ChapterInfoDTO { id: string; name: string; context: string; mode: string; index: number }
export interface LaneDTO { id: string; label: string; type: 'user-lane' | 'information-flow' | 'system'; index: number }
export interface SliceDTO { id: string; chapterId: string; label: string; index: number; status: SliceStatus; details: string; comments: CommentDTO[] }
export interface ElementDTO {
  id: string; chapterId: string; type: ElementType; name: string; description: string; details: string;
  context: string; laneId: string; sliceId: string; index: number; comments: CommentDTO[];
}
export interface ChapterDTO extends ChapterInfoDTO { lanes: LaneDTO[]; slices: SliceDTO[]; elements: ElementDTO[] }

export interface ModelChangeDTO {
  kind: 'added' | 'updated' | 'removed';
  entity: 'element' | 'slice' | 'chapter' | 'lane' | 'milestone';
  id: string;
  chapterId?: string;
}

export interface MilestoneSliceDTO {
  id: string; label: string; chapterId: string; chapterName: string;
  status: SliceStatus | null; assigneeId: string | null;
  /** Free text as entered on the slice, e.g. "3d". */
  estimate: string | null; timeSpent: string | null;
  /** True for slices of a completed milestone that no longer exist. */
  deleted: boolean;
}
export interface MilestoneInfoDTO {
  id: string; name: string; description: string;
  /** ISO date or null. */
  deadline: string | null; color: string;
  isCompleted: boolean; completedAt: string | null; sliceCount: number;
}
export interface MilestoneDTO extends MilestoneInfoDTO {
  /** Assigned slices (completed milestone: the slices at completion). */
  slices: MilestoneSliceDTO[];
}

export interface PbModel {
  // --- needs `model.read` --------------------------------------------------
  getContext(): Promise<PbContext>;
  /** Light list of all chapters in the workspace (no content). */
  listChapters(): Promise<ChapterInfoDTO[]>;
  /** Chapters are loaded lazily; this works for chapters that are not open. */
  getChapter(p: { chapterId: string }): Promise<ChapterDTO | null>;
  getSlice(p: { sliceId: string; chapterId?: string }): Promise<SliceDTO | null>;
  getElement(p: { elementId: string; chapterId?: string }): Promise<ElementDTO | null>;
  /** All milestones of the workspace (without slices). */
  listMilestones(): Promise<MilestoneInfoDTO[]>;
  /** One milestone with its assigned slices, status, estimate and time spent. */
  getMilestone(p: { milestoneId: string }): Promise<MilestoneDTO | null>;
  search(p: { query?: string; type?: ElementType; chapterId?: string; limit?: number }): Promise<ElementDTO[]>;
  /** Show an element or slice on the canvas (switches chapter if needed). */
  navigateTo(p: { chapterId: string; elementId?: string; sliceId?: string }): Promise<void>;
  /** Milestone changes include renames, description edits and slice (un)assignments. Changes are coalesced (~50 ms). Refetch what you need. Returns an unsubscribe function. */
  subscribe(filter: { chapterId?: string; sliceId?: string; elementId?: string; milestoneId?: string }, cb: (changes: ModelChangeDTO[]) => void): () => void;

  // --- needs `model.write` (rejected when readOnly; max 10 writes/s) ---------
  addElement(p: { chapterId: string; type: ElementType; name: string; laneId: string; sliceId: string; description?: string; details?: string; context?: string }): Promise<ElementDTO>;
  updateElement(p: { elementId: string; chapterId?: string; name?: string; description?: string; details?: string }): Promise<ElementDTO | null>;
  moveElement(p: { elementId: string; chapterId?: string; laneId: string; sliceId: string; index?: number }): Promise<void>;
  setSliceStatus(p: { sliceId: string; chapterId?: string; status: SliceStatus }): Promise<void>;
  /** Pass elementId or sliceId. */
  addComment(p: { elementId?: string; sliceId?: string; chapterId?: string; text: string; isTask?: boolean }): Promise<void>;
}

/** Error names you may see in rejections: PluginPermissionError, PluginReadOnlyError, PluginStorageLimitError, PluginRateLimitError, PluginValidationError, PluginNotFoundError, TypeError. */
