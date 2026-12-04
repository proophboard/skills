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
}

export interface PbContext {
  workspaceId?: string;
  chapterId?: string;
  sliceId?: string;
  elementId?: string;
  /** e.g. 'element-details' | 'slice-details' | 'lane-details' | 'element-description' | 'markdown-editor' */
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
  /** Fixed height in px (40..1200), or 'auto' to follow the content (default). */
  setHeight(height: number | 'auto'): Promise<void>;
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
  entity: 'element' | 'slice' | 'chapter' | 'lane';
  id: string;
  chapterId?: string;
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
  search(p: { query?: string; type?: ElementType; chapterId?: string; limit?: number }): Promise<ElementDTO[]>;
  /** Show an element or slice on the canvas (switches chapter if needed). */
  navigateTo(p: { chapterId: string; elementId?: string; sliceId?: string }): Promise<void>;
  /** Changes are coalesced (~50 ms). Refetch what you need. Returns an unsubscribe function. */
  subscribe(filter: { chapterId?: string; sliceId?: string; elementId?: string }, cb: (changes: ModelChangeDTO[]) => void): () => void;

  // --- needs `model.write` (rejected when readOnly; max 10 writes/s) ---------
  addElement(p: { chapterId: string; type: ElementType; name: string; laneId: string; sliceId: string; description?: string; details?: string; context?: string }): Promise<ElementDTO>;
  updateElement(p: { elementId: string; chapterId?: string; name?: string; description?: string; details?: string }): Promise<ElementDTO | null>;
  moveElement(p: { elementId: string; chapterId?: string; laneId: string; sliceId: string; index?: number }): Promise<void>;
  setSliceStatus(p: { sliceId: string; chapterId?: string; status: SliceStatus }): Promise<void>;
  /** Pass elementId or sliceId. */
  addComment(p: { elementId?: string; sliceId?: string; chapterId?: string; text: string; isTask?: boolean }): Promise<void>;
}

/** Error names you may see in rejections: PluginPermissionError, PluginReadOnlyError, PluginStorageLimitError, PluginRateLimitError, PluginValidationError, PluginNotFoundError, TypeError. */
