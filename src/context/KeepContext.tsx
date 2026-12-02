'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Note, NoteConnection, NoteConnectionRole, NoteVersion, Label, Category, ViewFilter, LayoutViewMode, FontSizeOption, AppThemeMode, ReadingSession, ActiveStopwatch, CalendarItem, CalendarEvent, CalendarTask, CalendarReminderNotice } from '@/types/note';
import {
  getAllNotesFromDB,
  getNoteByIdFromDB,
  findNoteByTitleOrIdFromDB,
  getChildNotesForParentFromDB,
  getNotesPagedFromDB,
  getNotesCountsSummaryFromDB,
  getStructureSummaryFromDB,
  HubTreeRecord,
  bulkInsertBenchmarkNotes,
  clearBenchmarkNotesFromDB,
  getBenchmarkNotesCountFromDB,
  getDatabaseStatsFromDB,
  getAllLabelsFromDB,
  getAllCategoriesFromDB,
  saveCategoryToDB,
  deleteCategoryFromDB,
  renameCategoryInDB,
  saveNoteToDB,
  saveMultipleNotesToDB,
  deleteNotePermanentlyFromDB,
  clearTrashFromDB,
  saveLabelToDB,
  deleteLabelFromDB,
  renameLabelInDB,
  deleteNotesByLabelFromDB,
  deleteNotesByCategoryFromDB,
  getSettingFromDB,
  saveSettingToDB,
  exportAllData,
  importAllData,
  getAllReadingSessionsFromDB,
  saveReadingSessionToDB,
  deleteReadingSessionFromDB,
  clearAllReadingSessionsFromDB,
  getAllCalendarItemsFromDB,
  saveCalendarItemToDB,
  deleteCalendarItemFromDB,
} from '@/lib/db';
import { setSyncLocalMediaFolder, initLocalMediaCache } from '@/lib/localPaste';
import { hashCategoryPassword, verifyCategoryPassword } from '@/lib/crypto';
import {
  isCategoryUnlockedInSession,
  unlockCategoryInSession,
  lockCategoryInSession as lockCategoryInSessionStore,
} from '@/lib/encryptionSession';
import { exportBackupZip, importBackupSmart, ImportResult } from '@/lib/backupZip';
import { healMojibake } from '@/lib/formatUtils';

export function getFontSizeInPx(size: FontSizeOption | string): string {
  switch (size) {
    case 'small': return '13.5px';
    case 'medium': return '15px';
    case 'large': return '17px';
    case 'xlarge': return '20px';
    case 'huge': return '24px';
    case 'max': return '28px';
    default:
      if (/^\d+(\.\d+)?(px)?$/.test(size)) {
        return size.endsWith('px') ? size : `${size}px`;
      }
      return '15px';
  }
}

interface KeepContextType {
  notes: Note[];
  labels: Label[];
  categories: Category[];
  isLoading: boolean;
  currentFilter: ViewFilter;
  selectedLabel: string | null;
  selectedCategory: string | null;
  defaultCategory: string | null;
  searchQuery: string;
  layoutMode: LayoutViewMode;
  darkMode: boolean;
  themeMode: AppThemeMode;
  fontSize: FontSizeOption;
  selectedNoteIds: string[];
  editingNote: Note | null;
  versionHistoryNote: Note | null;
  isDrawingModalOpen: boolean;
  drawingNoteId: string | null;
  isLabelModalOpen: boolean;
  isCategoryModalOpen: boolean;
  localMediaFolder: string;
  isLocalFolderModalOpen: boolean;
  isSettingsOpen: boolean;
  isGoogleDriveModalOpen: boolean;
  isPdfExportModalOpen: boolean;
  isJiraModalOpen: boolean;
  setIsJiraModalOpen: (open: boolean) => void;
  isSupportbenchModalOpen: boolean;
  setIsSupportbenchModalOpen: (open: boolean) => void;
  isExtractUrlModalOpen: boolean;
  setIsExtractUrlModalOpen: (open: boolean) => void;
  isAiChatModalOpen: boolean;
  setIsAiChatModalOpen: (open: boolean) => void;
  aiChatTargetNote: Note | null;
  setAiChatTargetNote: (note: Note | null) => void;
  openAiChatForNote: (note: Note) => void;
  openGeneralAiChat: () => void;
  aiChatInitialTab: 'chat' | 'bulk' | 'models';
  setAiChatInitialTab: (tab: 'chat' | 'bulk' | 'models') => void;
  bulkSummarizeInitialNoteIds: string[];
  setBulkSummarizeInitialNoteIds: (ids: string[]) => void;
  openBulkSummarize: (initialNoteIds?: string[]) => void;
  sharingNote: Note | null;

  // 1-Million Notes Scalability & Paging
  currentPage: number;
  pageSize: number;
  totalPages: number;
  totalNotesCount: number;
  totalActiveNotesCount: number;
  unconnectedCount: number;
  hubTrees: HubTreeRecord[];
  hideSubnotesFromFeed: boolean;
  setHideSubnotesFromFeed: (hide: boolean) => void;
  mapFocusNoteId: string | null;
  setMapFocusNoteId: (id: string | null) => void;
  openInKnowledgeMap: (noteId?: string | null) => void;
  toggleHubNote: (id: string) => Promise<void>;
  connectNotes: (
    sourceId: string,
    targetId: string,
    role: NoteConnectionRole,
    options?: { label?: string }
  ) => Promise<void>;
  disconnectNotes: (
    sourceId: string,
    targetId: string,
    role?: NoteConnectionRole | 'all'
  ) => Promise<void>;
  refreshStructureData: () => Promise<void>;
  categoryCounts: Record<string, number>;
  setCurrentPage: (page: number) => void;
  setPageSize: (size: number) => void;
  getNoteById: (id: string) => Promise<Note | undefined>;
  resolveNoteByTitleOrId: (titleOrId: string) => Promise<Note | undefined>;
  resolveOrCreateLinkedNote: (
    titleOrId: string,
    options?: {
      fallbackTitle?: string;
      category?: string | null;
    }
  ) => Promise<{ note: Note; created: boolean } | undefined>;
  getChildNotes: (parentId: string, childNoteIds?: string[]) => Promise<Note[]>;
  refreshNotesList: () => Promise<void>;
  databaseStats: {
    totalNotes: number;
    benchmarkNotes: number;
    activeNotes: number;
    labelsCount: number;
    categoriesCount: number;
  } | null;
  refreshDatabaseStats: () => Promise<void>;
  runBenchmarkGeneration: (count: number, onProgress?: (done: number, total: number) => void) => Promise<void>;
  clearBenchmarkNotes: (onProgress?: (done: number) => void) => Promise<number>;

  // Setters
  setCurrentFilter: (filter: ViewFilter, paramName?: string) => void;
  setDefaultCategory: (categoryName: string | null) => void;
  setSearchQuery: (query: string) => void;
  setLayoutMode: (mode: LayoutViewMode) => void;
  setDarkMode: (dark: boolean) => void;
  setThemeMode: (mode: AppThemeMode) => void;
  setFontSize: (size: FontSizeOption) => void;
  setEditingNote: (note: Note | null) => void;
  setVersionHistoryNote: (note: Note | null) => void;
  setSharingNote: (note: Note | null) => void;
  restoreNoteVersion: (noteId: string, versionId: string) => Promise<void>;
  createNoteSnapshot: (noteId: string, summary?: string) => Promise<void>;
  deleteNoteVersion: (noteId: string, versionId: string) => Promise<void>;
  setIsDrawingModalOpen: (open: boolean, noteId?: string | null) => void;
  setIsLabelModalOpen: (open: boolean) => void;
  setIsCategoryModalOpen: (open: boolean) => void;
  setLocalMediaFolder: (folder: string) => void;
  setIsLocalFolderModalOpen: (open: boolean) => void;
  setIsSettingsOpen: (open: boolean) => void;
  setIsGoogleDriveModalOpen: (open: boolean) => void;
  setIsPdfExportModalOpen: (open: boolean) => void;
  isDateCompileModalOpen: boolean;
  setIsDateCompileModalOpen: (open: boolean) => void;
  isNotionTemplateModalOpen: boolean;
  setIsNotionTemplateModalOpen: (open: boolean) => void;
  isMergeNotesModalOpen: boolean;
  setIsMergeNotesModalOpen: (open: boolean) => void;
  isWebExportModalOpen: boolean;
  setIsWebExportModalOpen: (open: boolean) => void;
  isExcelExportModalOpen: boolean;
  setIsExcelExportModalOpen: (open: boolean) => void;

  // Android & Mobile PWA Installation
  isInstallModalOpen: boolean;
  setIsInstallModalOpen: (open: boolean) => void;
  canInstallPwa: boolean;
  isPwaInstalled: boolean;
  promptInstallPwa: () => Promise<boolean>;

  // Selection
  toggleSelectNote: (id: string) => void;
  clearSelection: () => void;
  selectAllNotes: () => void;

  // Note CRUD
  addNote: (note: Partial<Note>) => Promise<Note>;
  updateNote: (id: string, updates: Partial<Note>, changeSummary?: string) => Promise<void>;
  togglePinNote: (id: string) => Promise<void>;
  toggleArchiveNote: (id: string) => Promise<void>;
  trashNote: (id: string) => Promise<void>;
  restoreNote: (id: string) => Promise<void>;
  deleteNotePermanently: (id: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  duplicateNote: (id: string) => Promise<Note | null>;
  reorderNotes: (notes: Note[]) => Promise<void>;

  // Batch actions
  batchDuplicate: () => Promise<void>;
  batchColor: (color: Note['color']) => Promise<void>;
  batchArchive: () => Promise<void>;
  batchTrash: () => Promise<void>;
  batchDeletePermanently: () => Promise<void>;
  batchAddLabel: (labelName: string) => Promise<void>;
  batchSetCategory: (categoryName: string | null) => Promise<void>;

  // Label CRUD
  createLabel: (name: string) => Promise<Label | null>;
  deleteLabel: (id: string, name: string) => Promise<void>;
  renameLabel: (id: string, oldName: string, newName: string) => Promise<void>;
  deleteAllNotesFromLabel: (labelName: string, permanent?: boolean) => Promise<number>;

  // Category CRUD & Locking
  createCategory: (name: string, color?: string, icon?: string) => Promise<Category | null>;
  updateCategory: (id: string, updates: { name: string; color?: string; icon?: string }) => Promise<void>;
  deleteCategory: (id: string, name: string) => Promise<void>;
  deleteAllNotesFromCategory: (categoryName: string, permanent?: boolean) => Promise<number>;
  lockCategory: (categoryId: string, password: string, hint?: string) => Promise<void>;
  removeCategoryLock: (categoryId: string, password: string) => Promise<boolean>;
  unlockCategoryForSession: (categoryNameOrId: string, password: string) => Promise<boolean>;
  relockCategoryInSession: (categoryNameOrId: string) => void;
  isCategoryLocked: (categoryNameOrId: string) => boolean;
  unlockedCategoryNames: string[];
  unlockCategoryModalTarget: Category | null;
  setUnlockCategoryModalTarget: (category: Category | null) => void;

  // Reading Stopwatch & Stats
  readingSessions: ReadingSession[];
  activeStopwatch: ActiveStopwatch | null;
  startReadingStopwatch: (noteId: string, noteTitle?: string, category?: string | null) => void;
  pauseReadingStopwatch: () => void;
  resumeReadingStopwatch: () => void;
  stopAndSaveReadingStopwatch: () => Promise<ReadingSession | null>;
  discardReadingStopwatch: () => void;
  deleteReadingSession: (sessionId: string) => Promise<void>;
  updateReadingSession: (sessionId: string, newDurationSeconds: number) => Promise<void>;
  updateNoteReadingTime: (noteId: string, newTotalSeconds: number) => Promise<void>;
  deleteNoteReadingStats: (noteId: string) => Promise<void>;
  clearAllReadingStats: () => Promise<void>;
  getNoteReadingStats: (noteId: string) => { totalSeconds: number; sessionCount: number; lastReadAt?: number };

  // Google Calendar (Events, Tasks, Reminders)
  calendarItems: CalendarItem[];
  addCalendarItem: (item: Omit<CalendarItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<CalendarItem>;
  updateCalendarItem: (id: string, updates: Partial<CalendarItem>) => Promise<void>;
  deleteCalendarItem: (id: string) => Promise<void>;
  toggleTaskComplete: (id: string) => Promise<void>;
  activeReminderNotices: CalendarReminderNotice[];
  dismissReminderNotice: (id: string) => void;

  // Backup / Data (ZIP & Intelligent Reconciliation)
  exportDataZip: () => Promise<void>;
  exportDataJSON: () => Promise<void>;
  importDataSmart: (file: File) => Promise<ImportResult>;
  importDataJSON: (jsonString: string) => Promise<boolean>;
  importSummary: ImportResult | null;
  setImportSummary: (result: ImportResult | null) => void;
}

const KeepContext = createContext<KeepContextType | null>(null);

export function KeepProvider({
  children,
  initialFilter = 'notes',
}: {
  children: React.ReactNode;
  initialFilter?: ViewFilter;
}) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(30);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalNotesCount, setTotalNotesCount] = useState<number>(0);
  const [totalActiveNotesCount, setTotalActiveNotesCount] = useState<number>(0);
  const [unconnectedCount, setUnconnectedCount] = useState<number>(0);
  const [hubTrees, setHubTrees] = useState<HubTreeRecord[]>([]);
  const [hideSubnotesFromFeed, setHideSubnotesFromFeedState] = useState<boolean>(false);
  const [mapFocusNoteId, setMapFocusNoteId] = useState<string | null>(null);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [databaseStats, setDatabaseStats] = useState<{
    totalNotes: number;
    benchmarkNotes: number;
    activeNotes: number;
    labelsCount: number;
    categoriesCount: number;
  } | null>(null);
  const [labels, setLabels] = useState<Label[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [readingSessions, setReadingSessions] = useState<ReadingSession[]>([]);
  const [calendarItems, setCalendarItems] = useState<CalendarItem[]>([]);
  const [activeReminderNotices, setActiveReminderNotices] = useState<CalendarReminderNotice[]>([]);
  const [activeStopwatch, setActiveStopwatch] = useState<ActiveStopwatch | null>(null);
  const [importSummary, setImportSummary] = useState<ImportResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [currentFilter, setCurrentFilterState] = useState<ViewFilter>(initialFilter);
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [defaultCategory, setDefaultCategoryState] = useState<string | null>(null);
  const [searchQuery, setSearchQueryState] = useState('');
  const setSearchQuery = useCallback((query: string) => {
    setSearchQueryState(query);
    setCurrentPage(1);
  }, []);
  const [layoutMode, setLayoutModeState] = useState<LayoutViewMode>('grid');
  const [darkMode, setDarkModeState] = useState(false);
  const [themeMode, setThemeModeState] = useState<AppThemeMode>('system');
  const [fontSize, setFontSizeState] = useState<FontSizeOption>('medium');
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);

  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const notesRef = useRef<Note[]>(notes);
  const editingNoteRef = useRef<Note | null>(editingNote);
  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);
  useEffect(() => {
    editingNoteRef.current = editingNote;
  }, [editingNote]);
  const skipInitialPagedFetchRef = useRef(false);
  const [versionHistoryNote, setVersionHistoryNote] = useState<Note | null>(null);
  const [isDrawingModalOpen, setIsDrawingModalOpenState] = useState(false);
  const [drawingNoteId, setDrawingNoteId] = useState<string | null>(null);
  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [unlockedCategoryNames, setUnlockedCategoryNames] = useState<string[]>([]);
  const [unlockCategoryModalTarget, setUnlockCategoryModalTarget] = useState<Category | null>(null);
  const [localMediaFolder, setLocalMediaFolderState] = useState('');
  const [isLocalFolderModalOpen, setIsLocalFolderModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isGoogleDriveModalOpen, setIsGoogleDriveModalOpen] = useState(false);
  const [isPdfExportModalOpen, setIsPdfExportModalOpen] = useState(false);
  const [isJiraModalOpen, setIsJiraModalOpen] = useState(false);
  const [isSupportbenchModalOpen, setIsSupportbenchModalOpen] = useState(false);
  const [isExtractUrlModalOpen, setIsExtractUrlModalOpen] = useState(false);
  const [isAiChatModalOpen, setIsAiChatModalOpen] = useState(false);
  const [aiChatTargetNote, setAiChatTargetNote] = useState<Note | null>(null);
  const [aiChatInitialTab, setAiChatInitialTab] = useState<'chat' | 'bulk' | 'models'>('chat');
  const [bulkSummarizeInitialNoteIds, setBulkSummarizeInitialNoteIds] = useState<string[]>([]);

  const openAiChatForNote = (note: Note) => {
    setAiChatTargetNote(note);
    setAiChatInitialTab('chat');
    setIsAiChatModalOpen(true);
  };

  const openGeneralAiChat = () => {
    setAiChatTargetNote(null);
    setAiChatInitialTab('chat');
    setIsAiChatModalOpen(true);
  };

  const openBulkSummarize = (initialNoteIds?: string[]) => {
    setAiChatTargetNote(null);
    setAiChatInitialTab('bulk');
    if (initialNoteIds && initialNoteIds.length > 0) {
      setBulkSummarizeInitialNoteIds(initialNoteIds);
    }
    setIsAiChatModalOpen(true);
  };
  const [isDateCompileModalOpen, setIsDateCompileModalOpen] = useState(false);
  const [isNotionTemplateModalOpen, setIsNotionTemplateModalOpen] = useState(false);
  const [isMergeNotesModalOpen, setIsMergeNotesModalOpen] = useState(false);
  const [isWebExportModalOpen, setIsWebExportModalOpen] = useState(false);
  const [isExcelExportModalOpen, setIsExcelExportModalOpen] = useState(false);
  const [sharingNote, setSharingNote] = useState<Note | null>(null);

  // Android & Mobile PWA Installation states
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [canInstallPwa, setCanInstallPwa] = useState(false);
  const [isPwaInstalled, setIsPwaInstalled] = useState(false);
  const deferredPromptRef = useRef<any>(null);

  // Register service worker and handle Android PWA beforeinstallprompt
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Detect if already installed (standalone mode or web-app)
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes('android-app://');

    if (isStandalone) {
      setIsPwaInstalled(true);
    }

    // Manage service worker for offline support and Android installability
    if ('serviceWorker' in navigator) {
      if (process.env.NODE_ENV !== 'production') {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => {
            regs.forEach((r) => r.unregister().catch(() => {}));
          })
          .catch(() => {});
      } else {
        navigator.serviceWorker
          .register('/sw.js')
          .then((reg) => reg.update().catch(() => {}))
          .catch((err) => {
            console.warn('Service Worker registration note:', err);
          });
      }
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferredPromptRef.current = e;
      setCanInstallPwa(true);
    };

    const handleAppInstalled = () => {
      deferredPromptRef.current = null;
      setCanInstallPwa(false);
      setIsPwaInstalled(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptInstallPwa = useCallback(async (): Promise<boolean> => {
    const promptEvent = deferredPromptRef.current;
    if (promptEvent) {
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice.outcome === 'accepted') {
          setIsPwaInstalled(true);
          setCanInstallPwa(false);
          deferredPromptRef.current = null;
          return true;
        }
      } catch (err) {
        console.warn('Install prompt error:', err);
      }
    }
    // If native prompt is not available or was dismissed, open the visual Android install guide modal
    setIsInstallModalOpen(true);
    return false;
  }, []);

  // Initialize data from IndexedDB
  const loadInitialData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [
        storedHideSubnotes,
      ] = await Promise.all([
        getSettingFromDB<boolean>('hideSubnotesFromFeed', false),
      ]);

      const [
        pagedResult,
        storedLabels,
        storedCategories,
        storedLayout,
        storedDark,
        storedFolder,
        storedThemeMode,
        storedFontSize,
        storedDefaultCategory,
        storedReadingSessions,
        storedCalendarItems,
      ] = await Promise.all([
        getNotesPagedFromDB({ filter: 'notes', page: 1, pageSize: 30, hideSubnotes: Boolean(storedHideSubnotes) }),
        getAllLabelsFromDB(),
        getAllCategoriesFromDB(),
        getSettingFromDB<LayoutViewMode>('layoutMode', 'grid'),
        getSettingFromDB<boolean>('darkMode', false),
        getSettingFromDB<string>('localMediaFolder', ''),
        getSettingFromDB<AppThemeMode>('themeMode', 'system'),
        getSettingFromDB<FontSizeOption>('fontSize', 'medium'),
        getSettingFromDB<string>('defaultCategory', ''),
        getAllReadingSessionsFromDB(),
        getAllCalendarItemsFromDB(),
      ]);

      setHideSubnotesFromFeedState(Boolean(storedHideSubnotes));

      const storedNotes = pagedResult.notes;
      setTotalNotesCount(pagedResult.totalCount);
      setTotalPages(pagedResult.totalPages);

      // Defer non-critical heavy work until after the first notes paint so refresh never freezes the UI
      const runWhenIdle = (fn: () => void, timeout = 1500) => {
        if (typeof window === 'undefined') return;
        const w = window as unknown as {
          requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        };
        if (typeof w.requestIdleCallback === 'function') {
          w.requestIdleCallback(fn, { timeout });
        } else {
          setTimeout(fn, 300);
        }
      };

      // Fast summary counts via index
      getNotesCountsSummaryFromDB(storedCategories.map((c) => c.name)).then((counts) => {
        setTotalActiveNotesCount(counts.totalActive);
        setCategoryCounts(counts.byCategory);
      }).catch(() => {});

      runWhenIdle(() => {
        getStructureSummaryFromDB()
          .then(({ hubTrees: trees, unconnectedCount: uCount }) => {
            setHubTrees(trees);
            setUnconnectedCount(uCount);
          })
          .catch(() => {});
        getDatabaseStatsFromDB().then((stats) => setDatabaseStats(stats)).catch(() => {});
      });

      // Hydrate offline media object URLs in the background without blocking first paint
      runWhenIdle(() => {
        initLocalMediaCache().catch(() => {});
      }, 3000);

      // Sync stored integration configurations (Jira, Supportbench, Ollama, Google Drive) from IndexedDB to localStorage if not yet set
      const syncSettingKeys = [
        'keep_jira_config',
        'keep_supportbench_config',
        'keep_ollama_config',
        'keep_gdrive_client_id',
        'keep_gdrive_export_folder',
        'keep_gdrive_import_folder',
        'keep_local_media_folder',
      ];
      for (const k of syncSettingKeys) {
        getSettingFromDB(k, null).then((val) => {
          if (val && typeof window !== 'undefined') {
            try {
              if (!localStorage.getItem(k)) {
                if (typeof val === 'string') {
                  localStorage.setItem(k, val);
                } else {
                  localStorage.setItem(k, JSON.stringify(val));
                }
              }
            } catch {
              // ignore
            }
          }
        }).catch(() => {});
      }

      setReadingSessions(storedReadingSessions);

      // Seed initial calendar items if empty
      if (storedCalendarItems.length === 0 && storedNotes.length === 0) {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        const todayStr = `${yyyy}-${mm}-${dd}`;
        const defaultItems: CalendarItem[] = [
          {
            id: 'cal-sample-1',
            type: 'event',
            title: '📅 Google Calendar inside Keep!',
            description: 'Create and organize your Events and Tasks with reminders right here.',
            startDate: todayStr,
            startTime: '10:00',
            endDate: todayStr,
            endTime: '11:00',
            isAllDay: false,
            color: '#039be5',
            location: 'Keep App',
            reminderMinutes: 15,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
          {
            id: 'cal-sample-2',
            type: 'task',
            title: 'Plan upcoming tasks & review notes',
            description: 'Mark tasks completed directly on the calendar or reschedule them.',
            dueDate: todayStr,
            dueTime: '15:00',
            isCompleted: false,
            color: '#0b8043',
            reminderMinutes: 10,
            createdAt: Date.now() + 1,
            updatedAt: Date.now() + 1,
          },
        ];
        for (const item of defaultItems) {
          await saveCalendarItemToDB(item);
        }
        setCalendarItems(defaultItems);
      } else {
        setCalendarItems(storedCalendarItems);
      }

      const initialThemeMode = storedThemeMode || 'system';
      const initialFontSize = storedFontSize || 'medium';

      setThemeModeState(initialThemeMode);
      setFontSizeState(initialFontSize);
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-font-size', initialFontSize);
        document.documentElement.style.setProperty('--note-font-size', getFontSizeInPx(initialFontSize));
      }

      const resolvedStoredFolder =
        storedFolder || (typeof window !== 'undefined' ? localStorage.getItem('keep_local_media_folder') || localStorage.getItem('localMediaFolder') || '' : '');
      if (resolvedStoredFolder) {
        setLocalMediaFolderState(resolvedStoredFolder);
        setSyncLocalMediaFolder(resolvedStoredFolder);
        saveSettingToDB('localMediaFolder', resolvedStoredFolder);
      } else {
        // Initialize with default server local-media path
        fetch('/api/local-media?action=default')
          .then((r) => r.json())
          .then((d) => {
            if (d?.defaultFolder) {
              setLocalMediaFolderState(d.defaultFolder);
              setSyncLocalMediaFolder(d.defaultFolder);
              saveSettingToDB('localMediaFolder', d.defaultFolder);
            }
          })
          .catch(() => {});
      }

      // Seed with sample welcome notes if empty
      if (pagedResult.totalCount === 0 && storedLabels.length === 0) {
        const welcomeLabel: Label = {
          id: 'label-' + Date.now(),
          name: 'Welcome',
          createdAt: Date.now(),
        };
        await saveLabelToDB(welcomeLabel);

        const now = Date.now();
        const initialNotes: Note[] = [
          {
            id: 'note-welcome-1',
            title: '✨ Welcome to Google Keep Offline!',
            content:
              'This is a complete, offline-first Google Keep clone running entirely locally inside your browser with IndexedDB.\n\nEverything you do is stored safe and persistent without any external server!\n\nTry features:\n- 📌 Pin & unpin notes\n- 🎨 Colors & background themes\n- 🏷️ Labels & Tagging\n- ☑️ Interactive checklists with completion progress\n- ⏰ Reminder notifications\n- 🖼️ Image attachments & drawing canvas\n- 📥 JSON export & import backup\n- 🔍 Instant fuzzy search and keyboard shortcuts!',
            isList: false,
            todos: [],
            color: 'sand',
            theme: 'notes',
            labels: ['Welcome'],
            isPinned: true,
            isArchived: false,
            isTrash: false,
            images: [],
            createdAt: now,
            updatedAt: now,
            order: 1,
          },
          {
            id: 'note-welcome-2',
            title: 'Weekly Groceries 🛒',
            content: '',
            isList: true,
            todos: [
              { id: '1', text: 'Organic oat milk', completed: true },
              { id: '2', text: 'Fresh avocados & limes', completed: true },
              { id: '3', text: 'Sourdough bread', completed: false },
              { id: '4', text: 'Ground coffee beans', completed: false },
              { id: '5', text: 'Dark chocolate (85%)', completed: false },
            ],
            color: 'mint',
            theme: 'groceries',
            labels: ['Welcome'],
            isPinned: false,
            isArchived: false,
            isTrash: false,
            images: [],
            createdAt: now - 60000,
            updatedAt: now - 60000,
            order: 2,
          },
          {
            id: 'note-welcome-3',
            title: 'Project Ideas 💡',
            content:
              'Ideas to build:\n- Personal knowledge management graph\n- Voice memo transcribers\n- Markdown blog generator\n- Interactive canvas whiteboard',
            isList: false,
            todos: [],
            color: 'blossom',
            theme: 'celebration',
            labels: [],
            isPinned: false,
            isArchived: false,
            isTrash: false,
            images: [],
            createdAt: now - 120000,
            updatedAt: now - 120000,
            order: 3,
          },
        ];

        await saveMultipleNotesToDB(initialNotes);
        setNotes(initialNotes);
        setLabels([welcomeLabel]);
      } else {
        const healedStoredNotes = storedNotes.map((n) => {
          const healedTitle = healMojibake(n.title);
          const healedContent = healMojibake(n.content);
          if (healedTitle !== n.title || healedContent !== n.content) {
            const healed = { ...n, title: healedTitle, content: healedContent };
            saveNoteToDB(healed).catch(() => {});
            return healed;
          }
          return n;
        });
        setNotes(healedStoredNotes);
        setLabels(storedLabels);
      }

      // Initialize default categories if none exist
      let resolvedCategories = storedCategories;
      if (storedCategories.length === 0) {
        const defaultCategories: Category[] = [
          { id: 'cat-personal', name: 'Personal', color: '#3b82f6', icon: '👤', createdAt: Date.now() },
          { id: 'cat-work', name: 'Work', color: '#10b981', icon: '💼', createdAt: Date.now() + 1 },
          { id: 'cat-ideas', name: 'Ideas', color: '#f59e0b', icon: '💡', createdAt: Date.now() + 2 },
          { id: 'cat-finance', name: 'Finance', color: '#8b5cf6', icon: '💰', createdAt: Date.now() + 3 },
        ];
        for (const cat of defaultCategories) {
          await saveCategoryToDB(cat);
        }
        resolvedCategories = defaultCategories;
      }
      setCategories(resolvedCategories);

      if (
        storedDefaultCategory &&
        resolvedCategories.some((c) => c.name.toLowerCase() === storedDefaultCategory.toLowerCase())
      ) {
        const matchedCat = resolvedCategories.find(
          (c) => c.name.toLowerCase() === storedDefaultCategory.toLowerCase()
        );
        setDefaultCategoryState(matchedCat ? matchedCat.name : storedDefaultCategory);
      } else {
        setDefaultCategoryState(null);
      }

      setLayoutModeState(storedLayout);

      let isDark = storedDark;
      if (initialThemeMode === 'system') {
        isDark = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      } else {
        isDark = initialThemeMode === 'dark';
      }

      setDarkModeState(isDark);
      if (typeof document !== 'undefined') {
        if (isDark) {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
      }
    } catch (err) {
      console.error('Failed to load DB initial data:', err);
    } finally {
      skipInitialPagedFetchRef.current = true;
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // 1-Million Scalable Helper: lookup note from visible memory or O(1) IndexedDB read
  const getNoteById = useCallback(
    async (id: string): Promise<Note | undefined> => {
      const fromMem = notesRef.current.find((n) => n.id === id);
      if (fromMem) return fromMem;
      const curEditing = editingNoteRef.current;
      if (curEditing && curEditing.id === id) return curEditing;
      return await getNoteByIdFromDB(id);
    },
    []
  );

  const resolveNoteByTitleOrId = useCallback(
    async (titleOrId: string): Promise<Note | undefined> => {
      const q = (titleOrId || '').trim().toLowerCase();
      if (!q) return undefined;
      const fromMem = notesRef.current.find(
        (n) => !n.isTrash && (n.id.toLowerCase() === q || (n.title && n.title.trim().toLowerCase() === q))
      );
      if (fromMem) return fromMem;
      const curEditing = editingNoteRef.current;
      if (
        curEditing &&
        !curEditing.isTrash &&
        (curEditing.id.toLowerCase() === q || (curEditing.title && curEditing.title.trim().toLowerCase() === q))
      ) {
        return curEditing;
      }
      return await findNoteByTitleOrIdFromDB(titleOrId);
    },
    []
  );

  const getChildNotes = useCallback(
    async (parentId: string, childNoteIds?: string[]): Promise<Note[]> => {
      return await getChildNotesForParentFromDB(parentId, childNoteIds);
    },
    []
  );

  const structureRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshStructureData = useCallback(async () => {
    if (structureRefreshTimerRef.current) {
      clearTimeout(structureRefreshTimerRef.current);
      structureRefreshTimerRef.current = null;
    }
    try {
      const { hubTrees: trees, unconnectedCount: uCount } = await getStructureSummaryFromDB();
      setHubTrees(trees);
      setUnconnectedCount(uCount);
    } catch (err) {
      console.warn('refreshStructureData error:', err);
    }
  }, []);

  const scheduleStructureRefresh = useCallback(() => {
    if (structureRefreshTimerRef.current) {
      clearTimeout(structureRefreshTimerRef.current);
    }
    structureRefreshTimerRef.current = setTimeout(() => {
      structureRefreshTimerRef.current = null;
      refreshStructureData().catch(() => {});
    }, 350);
  }, [refreshStructureData]);

  const sortNotesInView = useCallback((list: Note[], filter: ViewFilter): Note[] => {
    if (filter === 'trash' || filter === 'archive') {
      return [...list].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }
    return [...list].sort((a, b) => {
      if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }, []);

  const mergePagedNotes = useCallback((prev: Note[], freshNotes: Note[]): Note[] => {
    const prevById = new Map(prev.map((n) => [n.id, n]));
    const merged = freshNotes.map((dbNote) => {
      const existing = prevById.get(dbNote.id);
      if (existing && (existing.updatedAt || 0) > (dbNote.updatedAt || 0)) {
        return existing;
      }
      return dbNote;
    });
    return sortNotesInView(merged, currentFilter);
  }, [sortNotesInView, currentFilter]);

  // Refresh current visible page slice and metadata
  const notesListRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshNotesList = useCallback(async () => {
    if (notesListRefreshTimerRef.current) {
      clearTimeout(notesListRefreshTimerRef.current);
      notesListRefreshTimerRef.current = null;
    }
    try {
      const res = await getNotesPagedFromDB({
        filter: currentFilter,
        category: selectedCategory,
        label: selectedLabel,
        searchQuery,
        page: currentPage,
        pageSize,
        hideSubnotes: hideSubnotesFromFeed,
      });
      setNotes((prev) => mergePagedNotes(prev, res.notes));
      setTotalNotesCount(res.totalCount);
      setTotalPages(res.totalPages);
      if (currentPage > res.totalPages && res.totalPages >= 1) {
        setCurrentPage(res.totalPages);
      }

      const catNames = categories.map((c) => c.name);
      const summary = await getNotesCountsSummaryFromDB(catNames);
      setTotalActiveNotesCount(summary.totalActive);
      setCategoryCounts(summary.byCategory);

      scheduleStructureRefresh();

      const stats = await getDatabaseStatsFromDB();
      setDatabaseStats(stats);
    } catch (err) {
      console.warn('refreshNotesList error:', err);
    }
  }, [currentFilter, selectedCategory, selectedLabel, searchQuery, currentPage, pageSize, hideSubnotesFromFeed, categories, scheduleStructureRefresh, mergePagedNotes]);

  const scheduleNotesListRefresh = useCallback(() => {
    if (notesListRefreshTimerRef.current) {
      clearTimeout(notesListRefreshTimerRef.current);
    }
    notesListRefreshTimerRef.current = setTimeout(() => {
      notesListRefreshTimerRef.current = null;
      refreshNotesList().catch(() => {});
    }, 300);
  }, [refreshNotesList]);

  // Auto-fetch paged notes slice whenever navigation, search, or pagination changes
  useEffect(() => {
    if (isLoading) return;
    if (
      skipInitialPagedFetchRef.current &&
      currentFilter === 'notes' &&
      !selectedCategory &&
      !selectedLabel &&
      !searchQuery &&
      currentPage === 1 &&
      pageSize === 30
    ) {
      skipInitialPagedFetchRef.current = false;
      return;
    }
    skipInitialPagedFetchRef.current = false;
    let cancelled = false;

    const runFetch = () => {
      getNotesPagedFromDB({
        filter: currentFilter,
        category: selectedCategory,
        label: selectedLabel,
        searchQuery,
        page: currentPage,
        pageSize,
        hideSubnotes: hideSubnotesFromFeed,
      })
        .then((res) => {
          if (cancelled) return;
          React.startTransition(() => {
            setNotes((prev) => mergePagedNotes(prev, res.notes));
            setTotalNotesCount(res.totalCount);
            setTotalPages(res.totalPages);
          });
        })
        .catch(() => {});
    };

    if (searchQuery) {
      const timer = setTimeout(runFetch, 120);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }

    runFetch();
    return () => {
      cancelled = true;
    };
  }, [currentFilter, selectedCategory, selectedLabel, searchQuery, currentPage, pageSize, hideSubnotesFromFeed, isLoading, mergePagedNotes]);

  // Database stats and benchmark runner
  const refreshDatabaseStats = useCallback(async () => {
    const stats = await getDatabaseStatsFromDB();
    setDatabaseStats(stats);
  }, []);

  const runBenchmarkGeneration = useCallback(
    async (count: number, onProgress?: (done: number, total: number) => void) => {
      await bulkInsertBenchmarkNotes(count, onProgress);
      await refreshNotesList();
    },
    [refreshNotesList]
  );

  const clearBenchmarkNotes = useCallback(
    async (onProgress?: (deleted: number) => void): Promise<number> => {
      const deleted = await clearBenchmarkNotesFromDB(onProgress);
      await refreshNotesList();
      return deleted;
    },
    [refreshNotesList]
  );

  // Listen to OS theme changes when themeMode is 'system'
  useEffect(() => {
    if (themeMode !== 'system' || typeof window === 'undefined') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (e: MediaQueryListEvent) => {
      setDarkModeState(e.matches);
      if (e.matches) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    };
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, [themeMode]);

  // View Filter setter
  const setCurrentFilter = useCallback(
    (filter: ViewFilter, paramName?: string) => {
      setCurrentFilterState(filter);
      setCurrentPage(1);
      if (filter === 'label') {
        setSelectedLabel(paramName || null);
        setSelectedCategory(null);
      } else if (filter === 'category') {
        setSelectedCategory(paramName || null);
        setSelectedLabel(null);
        if (paramName) {
          const cat = categories.find((c) => c.name.toLowerCase() === paramName.toLowerCase());
          if (cat?.isLocked && !isCategoryUnlockedInSession(cat.name)) {
            setUnlockCategoryModalTarget(cat);
          }
        }
      } else {
        setSelectedLabel(null);
        setSelectedCategory(null);
      }
      setSelectedNoteIds([]);
    },
    [categories]
  );

  // Font Size setter
  const setFontSize = useCallback((size: FontSizeOption) => {
    setFontSizeState(size);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-font-size', size);
      document.documentElement.style.setProperty('--note-font-size', getFontSizeInPx(size));
    }
    saveSettingToDB('fontSize', size);
  }, []);

  // Default Category setter
  const setDefaultCategory = useCallback((categoryName: string | null) => {
    const normalized = categoryName && categoryName.trim() ? categoryName.trim() : null;
    setDefaultCategoryState(normalized);
    saveSettingToDB('defaultCategory', normalized || '');
  }, []);

  // Theme Mode setter (system | light | dark)
  const setThemeMode = useCallback((mode: AppThemeMode) => {
    setThemeModeState(mode);
    saveSettingToDB('themeMode', mode);
    let isDark = false;
    if (mode === 'system') {
      isDark = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    } else {
      isDark = mode === 'dark';
    }
    setDarkModeState(isDark);
    saveSettingToDB('darkMode', isDark);
    if (typeof document !== 'undefined') {
      if (isDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    }
  }, []);

  // Quick Dark Mode toggle (light <-> dark)
  const setDarkMode = useCallback((dark: boolean) => {
    setDarkModeState(dark);
    const newMode: AppThemeMode = dark ? 'dark' : 'light';
    setThemeModeState(newMode);
    saveSettingToDB('darkMode', dark);
    saveSettingToDB('themeMode', newMode);
    if (typeof document !== 'undefined') {
      if (dark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    }
  }, []);

  // Layout mode setter
  const setLayoutMode = useCallback((mode: LayoutViewMode) => {
    setLayoutModeState(mode);
    saveSettingToDB('layoutMode', mode);
  }, []);

  const setHideSubnotesFromFeed = useCallback((hide: boolean) => {
    setHideSubnotesFromFeedState(hide);
    setCurrentPage(1);
    saveSettingToDB('hideSubnotesFromFeed', hide);
  }, []);

  const openInKnowledgeMap = useCallback(
    (noteId?: string | null) => {
      setMapFocusNoteId(noteId || null);
      setEditingNote(null);
      setCurrentFilterState('notes');
      setLayoutModeState('map');
      saveSettingToDB('layoutMode', 'map');
    },
    []
  );

  // Drawing modal setter
  const setIsDrawingModalOpen = useCallback((open: boolean, noteId?: string | null) => {
    setIsDrawingModalOpenState(open);
    setDrawingNoteId(noteId || null);
  }, []);

  // Local media folder setter
  const setLocalMediaFolder = useCallback((folder: string) => {
    setLocalMediaFolderState(folder);
    setSyncLocalMediaFolder(folder);
    saveSettingToDB('localMediaFolder', folder);
    if (typeof window !== 'undefined') {
      localStorage.setItem('keep_local_media_folder', folder);
      localStorage.setItem('localMediaFolder', folder);
    }
  }, []);

  // Selection handlers
  const toggleSelectNote = useCallback((id: string) => {
    setSelectedNoteIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedNoteIds([]);
  }, []);

  const selectAllNotes = useCallback(() => {
    // Select all visible notes in current view
    setSelectedNoteIds(notes.map((n) => n.id));
  }, [notes]);

  // Note actions
  const addNote = useCallback(
    async (noteData: Partial<Note>): Promise<Note> => {
      const now = Date.now();
      const initialVersion: NoteVersion = {
        id: 'ver-' + now,
        timestamp: now,
        title: noteData.title || '',
        content: noteData.content || '',
        isList: noteData.isList || false,
        todos: noteData.todos ? JSON.parse(JSON.stringify(noteData.todos)) : [],
        color: noteData.color || 'default',
        theme: noteData.theme || 'none',
        changeSummary: 'Created note',
      };

      const newNote: Note = {
        id: noteData.id || ('note-' + now + '-' + Math.random().toString(36).substring(2, 7)),
        title: noteData.title || '',
        content: noteData.content || '',
        isList: noteData.isList || false,
        todos: noteData.todos || [],
        color: noteData.color || 'default',
        theme: noteData.theme || 'none',
        labels: noteData.labels || (selectedLabel ? [selectedLabel] : []),
        category: noteData.category !== undefined ? noteData.category : (selectedCategory || defaultCategory || null),
        isPinned: noteData.isPinned || false,
        isArchived: noteData.isArchived || false,
        isTrash: false,
        reminder: noteData.reminder || null,
        images: noteData.images || [],
        drawings: noteData.drawings || [],
        linkedNoteIds: noteData.linkedNoteIds || [],
        connections: noteData.connections || [],
        isHub: Boolean(noteData.isHub),
        childNoteIds: noteData.childNoteIds || [],
        parentNoteId: noteData.parentNoteId || null,
        noteType: noteData.noteType || 'default',
        isEncrypted: noteData.isEncrypted || false,
        encryptedData: noteData.encryptedData || null,
        versions: [initialVersion],
        createdAt: now,
        updatedAt: now,
        order: now,
      };

      const nextNotes = sortNotesInView([newNote, ...notesRef.current.filter((n) => n.id !== newNote.id)], currentFilter);
      notesRef.current = nextNotes;
      setNotes((prev) => sortNotesInView([newNote, ...prev.filter((n) => n.id !== newNote.id)], currentFilter));
      await saveNoteToDB(newNote);
      scheduleNotesListRefresh();
      return newNote;
    },
    [selectedLabel, selectedCategory, defaultCategory, scheduleNotesListRefresh, sortNotesInView, currentFilter]
  );

  const resolveOrCreateLinkedNote = useCallback(
    async (
      titleOrId: string,
      options?: {
        fallbackTitle?: string;
        category?: string | null;
      }
    ): Promise<{ note: Note; created: boolean } | undefined> => {
      const primary = (titleOrId || '').trim();
      const fallback = (options?.fallbackTitle || '').trim();
      if (!primary && !fallback) return undefined;

      let found = primary ? await resolveNoteByTitleOrId(primary) : undefined;
      if (!found && fallback && fallback.toLowerCase() !== primary.toLowerCase()) {
        found = await resolveNoteByTitleOrId(fallback);
      }
      if (found) {
        return { note: found, created: false };
      }

      const titleToCreate = fallback || primary;
      if (!titleToCreate) return undefined;

      const created = await addNote({
        title: titleToCreate,
        content: '',
        category: options?.category !== undefined ? options.category : undefined,
      });
      return { note: created, created: true };
    },
    [resolveNoteByTitleOrId, addNote]
  );

  const noteMatchesCurrentView = useCallback(
    (n: Note): boolean => {
      if (currentFilter === 'trash') return Boolean(n.isTrash);
      if (currentFilter === 'archive') return !n.isTrash && Boolean(n.isArchived);
      if (n.isTrash || n.isArchived) return false;
      if (hideSubnotesFromFeed && (currentFilter === 'notes' || currentFilter === 'category') && n.parentNoteId) {
        return false;
      }
      if (currentFilter === 'reminders') return Boolean(n.reminder);
      if (currentFilter === 'category') return (n.category || null) === selectedCategory;
      if (currentFilter === 'label') return Boolean(selectedLabel && (n.labels || []).includes(selectedLabel));
      return true;
    },
    [currentFilter, selectedCategory, selectedLabel, hideSubnotesFromFeed]
  );

  const updateNote = useCallback(
    async (id: string, updates: Partial<Note>, changeSummary?: string) => {
      const target =
        notes.find((n) => n.id === id) ||
        (editingNote && editingNote.id === id ? editingNote : undefined) ||
        (await getNoteByIdFromDB(id));
      if (!target) return;

      const hasContentChange =
        (updates.title !== undefined && updates.title !== target.title) ||
        (updates.content !== undefined && updates.content !== target.content) ||
        (updates.isList !== undefined && updates.isList !== target.isList) ||
        (updates.todos !== undefined && JSON.stringify(updates.todos) !== JSON.stringify(target.todos)) ||
        (updates.color !== undefined && updates.color !== target.color) ||
        (updates.theme !== undefined && updates.theme !== target.theme);

      let newVersions = updates.versions !== undefined ? updates.versions : [...(target.versions || [])];

      if (hasContentChange && updates.versions === undefined) {
        const snapshot: NoteVersion = {
          id: 'ver-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
          timestamp: target.updatedAt || target.createdAt || Date.now(),
          title: target.title,
          content: target.content,
          isList: target.isList,
          todos: target.todos ? JSON.parse(JSON.stringify(target.todos)) : [],
          color: target.color,
          theme: target.theme,
          changeSummary: changeSummary || 'Edited note',
        };

        const lastVer = newVersions[0];
        const isDuplicate =
          lastVer &&
          lastVer.title === snapshot.title &&
          lastVer.content === snapshot.content &&
          JSON.stringify(lastVer.todos) === JSON.stringify(snapshot.todos) &&
          lastVer.color === snapshot.color &&
          lastVer.theme === snapshot.theme;

        if (!isDuplicate) {
          newVersions = [snapshot, ...newVersions];
        }
      }

      const updated: Note = {
        ...target,
        ...updates,
        versions: newVersions,
        updatedAt: Math.max(Date.now(), (target.updatedAt || 0) + 1),
      };

      const staysInView = noteMatchesCurrentView(updated);
      setNotes((prev) => {
        const remaining = prev.filter((n) => n.id !== id);
        if (!staysInView) {
          return remaining;
        }
        return sortNotesInView([updated, ...remaining], currentFilter);
      });

      setEditingNote((prev) => {
        if (prev && prev.id === id) {
          return updated;
        }
        return prev;
      });

      setVersionHistoryNote((prev) => {
        if (prev && prev.id === id) {
          return updated;
        }
        return prev;
      });

      await saveNoteToDB(updated);

      const membershipChanged =
        updates.isTrash !== undefined ||
        updates.isArchived !== undefined ||
        updates.category !== undefined ||
        updates.labels !== undefined ||
        updates.reminder !== undefined ||
        updates.isPinned !== undefined ||
        (hideSubnotesFromFeed && updates.parentNoteId !== undefined) ||
        (currentFilter === 'unconnected' &&
          (updates.isHub !== undefined ||
            updates.parentNoteId !== undefined ||
            updates.childNoteIds !== undefined ||
            updates.linkedNoteIds !== undefined ||
            updates.connections !== undefined ||
            updates.content !== undefined));

      const structureChanged =
        updates.isHub !== undefined ||
        updates.parentNoteId !== undefined ||
        updates.childNoteIds !== undefined ||
        updates.linkedNoteIds !== undefined ||
        updates.connections !== undefined ||
        (Boolean(target.isHub || target.parentNoteId) && updates.title !== undefined);

      if (membershipChanged) {
        scheduleNotesListRefresh();
      } else if (structureChanged) {
        scheduleStructureRefresh();
      }
    },
    [notes, editingNote, noteMatchesCurrentView, scheduleNotesListRefresh, scheduleStructureRefresh, hideSubnotesFromFeed, currentFilter, sortNotesInView]
  );

  const toggleHubNote = useCallback(
    async (id: string) => {
      const target =
        notes.find((n) => n.id === id) ||
        (editingNote && editingNote.id === id ? editingNote : undefined) ||
        (await getNoteByIdFromDB(id));
      if (!target) return;
      const nextIsHub = !target.isHub;
      await updateNote(id, {
        isHub: nextIsHub,
        noteType: nextIsHub ? 'notion' : (target.noteType || 'default'),
      });
    },
    [notes, editingNote, updateNote]
  );

  const connectNotes = useCallback(
    async (
      sourceId: string,
      targetId: string,
      role: NoteConnectionRole,
      options?: { label?: string }
    ) => {
      if (!sourceId || !targetId || sourceId === targetId) return;
      const [source, target] = await Promise.all([
        getNoteById(sourceId),
        getNoteById(targetId),
      ]);
      if (!source || !target) return;

      if (role === 'part_of') {
        // Place source as a child of target (target becomes parent Hub/page)
        if (source.parentNoteId && source.parentNoteId !== targetId) {
          const oldParent = await getNoteById(source.parentNoteId);
          if (oldParent) {
            await updateNote(oldParent.id, {
              childNoteIds: (oldParent.childNoteIds || []).filter((cid) => cid !== sourceId),
            });
          }
        }
        const nextChildIds = Array.from(new Set([...(target.childNoteIds || []), sourceId]));
        await updateNote(target.id, {
          childNoteIds: nextChildIds,
          noteType: 'notion',
        });
        await updateNote(source.id, {
          parentNoteId: target.id,
        });
        return;
      }

      const existingConnections: NoteConnection[] = [...(source.connections || [])];
      const existingIdx = existingConnections.findIndex(
        (c) => c.targetId === targetId && c.role === role
      );
      const nextConn: NoteConnection = {
        targetId,
        role,
        label: options?.label,
        createdAt: Date.now(),
      };
      if (existingIdx >= 0) {
        existingConnections[existingIdx] = { ...existingConnections[existingIdx], ...nextConn };
      } else {
        existingConnections.push(nextConn);
      }
      const nextLinkedIds = Array.from(new Set([...(source.linkedNoteIds || []), targetId]));
      await updateNote(source.id, {
        connections: existingConnections,
        linkedNoteIds: nextLinkedIds,
      });
    },
    [getNoteById, updateNote]
  );

  const disconnectNotes = useCallback(
    async (
      sourceId: string,
      targetId: string,
      role: NoteConnectionRole | 'all' = 'all'
    ) => {
      if (!sourceId || !targetId) return;
      const [source, target] = await Promise.all([
        getNoteById(sourceId),
        getNoteById(targetId),
      ]);

      const escapeRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      const cleanContentMentions = (html: string, idToRemove: string, titleToRemove?: string): string => {
        if (!html) return html;
        let next = html;
        if (idToRemove) {
          const escapedId = escapeRx(idToRemove);
          next = next.replace(
            new RegExp(`<span\\b[^>]*data-note-(?:id|link-id)=["']${escapedId}["'][^>]*>[\\s\\S]*?<\\/span>`, 'gi'),
            ''
          );
          next = next.replace(
            new RegExp(`\\[\\[${escapedId}\\|[^\\]]+\\]\\]`, 'g'),
            ''
          );
        }
        if (titleToRemove && titleToRemove.trim()) {
          const escapedTitle = escapeRx(titleToRemove.trim());
          next = next.replace(
            new RegExp(`<span\\b[^>]*data-note-(?:title|link-title)=["']${escapedTitle}["'][^>]*>[\\s\\S]*?<\\/span>`, 'gi'),
            ''
          );
          next = next.replace(new RegExp(`\\[\\[${escapedTitle}\\]\\]`, 'gi'), '');
        }
        return next;
      };

      if (source) {
        const updates: Partial<Note> = {};
        if (role === 'part_of' || role === 'all') {
          if (source.parentNoteId === targetId) {
            updates.parentNoteId = null;
          }
          if ((source.childNoteIds || []).includes(targetId)) {
            updates.childNoteIds = (source.childNoteIds || []).filter((id) => id !== targetId);
          }
        }
        const nextConns = (source.connections || []).filter(
          (c) => c.targetId !== targetId || (role !== 'all' && c.role !== role)
        );
        if (nextConns.length !== (source.connections || []).length) {
          updates.connections = nextConns;
        }
        const stillHasRoleConn = nextConns.some((c) => c.targetId === targetId);
        if (!stillHasRoleConn && (role === 'all' || role !== 'part_of')) {
          if ((source.linkedNoteIds || []).includes(targetId)) {
            updates.linkedNoteIds = (source.linkedNoteIds || []).filter((id) => id !== targetId);
          }
          const cleaned = cleanContentMentions(source.content || '', targetId, target?.title);
          if (cleaned !== (source.content || '')) {
            updates.content = cleaned;
          }
        }
        if (Object.keys(updates).length > 0) {
          await updateNote(source.id, updates);
        }
      }

      if (target) {
        const updates: Partial<Note> = {};
        if (role === 'part_of' || role === 'all') {
          if (target.parentNoteId === sourceId) {
            updates.parentNoteId = null;
          }
          if ((target.childNoteIds || []).includes(sourceId)) {
            updates.childNoteIds = (target.childNoteIds || []).filter((id) => id !== sourceId);
          }
        }
        if (role === 'all') {
          const nextConns = (target.connections || []).filter((c) => c.targetId !== sourceId);
          if (nextConns.length !== (target.connections || []).length) {
            updates.connections = nextConns;
          }
          if ((target.linkedNoteIds || []).includes(sourceId)) {
            updates.linkedNoteIds = (target.linkedNoteIds || []).filter((id) => id !== sourceId);
          }
          const cleaned = cleanContentMentions(target.content || '', sourceId, source?.title);
          if (cleaned !== (target.content || '')) {
            updates.content = cleaned;
          }
        }
        if (Object.keys(updates).length > 0) {
          await updateNote(target.id, updates);
        }
      }
    },
    [getNoteById, updateNote]
  );

  const restoreNoteVersion = useCallback(
    async (noteId: string, versionId: string) => {
      const target = notes.find((n) => n.id === noteId);
      if (!target || !target.versions) return;
      const ver = target.versions.find((v) => v.id === versionId);
      if (!ver) return;

      const preRestoreSnapshot: NoteVersion = {
        id: 'ver-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        timestamp: Date.now(),
        title: target.title,
        content: target.content,
        isList: target.isList,
        todos: target.todos ? JSON.parse(JSON.stringify(target.todos)) : [],
        color: target.color,
        theme: target.theme,
        changeSummary: `Before restoring version from ${new Date(ver.timestamp).toLocaleTimeString()}`,
      };

      const updatedVersions = [preRestoreSnapshot, ...target.versions];

      await updateNote(
        noteId,
        {
          title: ver.title,
          content: ver.content,
          isList: ver.isList,
          todos: ver.todos ? JSON.parse(JSON.stringify(ver.todos)) : [],
          color: ver.color,
          theme: ver.theme,
          versions: updatedVersions,
        },
        `Restored version from ${new Date(ver.timestamp).toLocaleTimeString()}`
      );
    },
    [notes, updateNote]
  );

  const createNoteSnapshot = useCallback(
    async (noteId: string, summary?: string) => {
      const target = notes.find((n) => n.id === noteId);
      if (!target) return;

      const snapshot: NoteVersion = {
        id: 'ver-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        timestamp: Date.now(),
        title: target.title,
        content: target.content,
        isList: target.isList,
        todos: target.todos ? JSON.parse(JSON.stringify(target.todos)) : [],
        color: target.color,
        theme: target.theme,
        changeSummary: summary || 'Manual snapshot checkpoint',
      };

      const updatedVersions = [snapshot, ...(target.versions || [])];
      await updateNote(noteId, { versions: updatedVersions });
    },
    [notes, updateNote]
  );

  const deleteNoteVersion = useCallback(
    async (noteId: string, versionId: string) => {
      const target = notes.find((n) => n.id === noteId);
      if (!target || !target.versions) return;
      const updatedVersions = target.versions.filter((v) => v.id !== versionId);
      await updateNote(noteId, { versions: updatedVersions });
    },
    [notes, updateNote]
  );

  const togglePinNote = useCallback(
    async (id: string) => {
      const note =
        notes.find((n) => n.id === id) ||
        (editingNote && editingNote.id === id ? editingNote : undefined) ||
        (await getNoteByIdFromDB(id));
      if (!note) return;
      await updateNote(id, { isPinned: !note.isPinned, isArchived: false });
    },
    [notes, editingNote, updateNote]
  );

  const toggleArchiveNote = useCallback(
    async (id: string) => {
      const note = await getNoteById(id);
      if (!note) return;
      await updateNote(id, { isArchived: !note.isArchived, isPinned: false });
    },
    [getNoteById, updateNote]
  );

  const trashNote = useCallback(
    async (id: string) => {
      await updateNote(id, { isTrash: true, isPinned: false, trashedAt: Date.now() });
      setSelectedNoteIds((prev) => prev.filter((i) => i !== id));
      setEditingNote((prev) => (prev?.id === id ? null : prev));
    },
    [updateNote]
  );

  const restoreNote = useCallback(
    async (id: string) => {
      await updateNote(id, { isTrash: false, trashedAt: null });
    },
    [updateNote]
  );

  const deleteNotePermanently = useCallback(
    async (id: string) => {
      await deleteNotePermanentlyFromDB(id);
      setNotes((prev) => prev.filter((n) => n.id !== id));
      setSelectedNoteIds((prev) => prev.filter((i) => i !== id));
      setEditingNote((prev) => (prev?.id === id ? null : prev));
      await refreshNotesList();
    },
    [refreshNotesList]
  );

  const emptyTrash = useCallback(async () => {
    await clearTrashFromDB();
    setNotes((prev) => prev.filter((n) => !n.isTrash));
    setSelectedNoteIds([]);
    await refreshNotesList();
  }, [refreshNotesList]);

  const duplicateNote = useCallback(
    async (id: string): Promise<Note | null> => {
      const original = notes.find((n) => n.id === id);
      if (!original) return null;
      const now = Date.now();
      const copy: Note = {
        ...original,
        id: 'note-' + now + '-' + Math.random().toString(36).substring(2, 7),
        title: original.title ? `${original.title} (Copy)` : 'Copy of note',
        todos: (original.todos || []).map((t, idx) => ({ ...t, id: 'todo-' + now + '-' + idx })),
        images: [...(original.images || [])],
        drawings: [...(original.drawings || [])],
        labels: [...(original.labels || [])],
        category: original.category || null,
        linkedNoteIds: [...(original.linkedNoteIds || [])],
        childNoteIds: [...(original.childNoteIds || [])],
        parentNoteId: original.parentNoteId || null,
        noteType: original.noteType || 'default',
        isEncrypted: original.isEncrypted || false,
        encryptedData: original.encryptedData ? { ...original.encryptedData } : null,
        createdAt: now,
        updatedAt: now,
        order: now,
      };
      await saveNoteToDB(copy);
      setNotes((prev) => [copy, ...prev]);
      return copy;
    },
    [notes]
  );

  const batchDuplicate = useCallback(async () => {
    const clones: Note[] = [];
    const now = Date.now();
    for (let i = 0; i < selectedNoteIds.length; i++) {
      const id = selectedNoteIds[i];
      const original = notes.find((n) => n.id === id);
      if (!original) continue;
      const cloneTime = now + i;
      const copy: Note = {
        ...original,
        id: 'note-' + cloneTime + '-' + Math.random().toString(36).substring(2, 7),
        title: original.title ? `${original.title} (Copy)` : 'Copy of note',
        todos: (original.todos || []).map((t, idx) => ({ ...t, id: 'todo-' + cloneTime + '-' + idx })),
        images: [...(original.images || [])],
        drawings: [...(original.drawings || [])],
        labels: [...(original.labels || [])],
        category: original.category || null,
        linkedNoteIds: [...(original.linkedNoteIds || [])],
        childNoteIds: [...(original.childNoteIds || [])],
        parentNoteId: original.parentNoteId || null,
        noteType: original.noteType || 'default',
        isEncrypted: original.isEncrypted || false,
        encryptedData: original.encryptedData ? { ...original.encryptedData } : null,
        createdAt: cloneTime,
        updatedAt: cloneTime,
        order: cloneTime,
      };
      await saveNoteToDB(copy);
      clones.push(copy);
    }
    if (clones.length > 0) {
      setNotes((prev) => [...clones, ...prev]);
    }
    clearSelection();
  }, [selectedNoteIds, notes, clearSelection]);

  const reorderNotes = useCallback(async (reordered: Note[]) => {
    setNotes(reordered);
    const updatedWithOrder = reordered.map((note, index) => ({
      ...note,
      order: reordered.length - index,
    }));
    await saveMultipleNotesToDB(updatedWithOrder);
  }, []);

  // Batch actions
  const batchColor = useCallback(
    async (color: Note['color']) => {
      for (const id of selectedNoteIds) {
        await updateNote(id, { color });
      }
      clearSelection();
    },
    [selectedNoteIds, updateNote, clearSelection]
  );

  const batchArchive = useCallback(async () => {
    for (const id of selectedNoteIds) {
      await updateNote(id, { isArchived: true, isPinned: false });
    }
    clearSelection();
  }, [selectedNoteIds, updateNote, clearSelection]);

  const batchTrash = useCallback(async () => {
    for (const id of selectedNoteIds) {
      await updateNote(id, { isTrash: true, isPinned: false, trashedAt: Date.now() });
    }
    clearSelection();
  }, [selectedNoteIds, updateNote, clearSelection]);

  const batchDeletePermanently = useCallback(async () => {
    for (const id of selectedNoteIds) {
      await deleteNotePermanentlyFromDB(id);
    }
    setNotes((prev) => prev.filter((n) => !selectedNoteIds.includes(n.id)));
    clearSelection();
    await refreshNotesList();
  }, [selectedNoteIds, clearSelection, refreshNotesList]);

  const batchAddLabel = useCallback(
    async (labelName: string) => {
      for (const id of selectedNoteIds) {
        const note = notes.find((n) => n.id === id);
        if (note && !note.labels.includes(labelName)) {
          await updateNote(id, { labels: [...note.labels, labelName] });
        }
      }
      clearSelection();
    },
    [selectedNoteIds, notes, updateNote, clearSelection]
  );

  const batchSetCategory = useCallback(
    async (categoryName: string | null) => {
      for (const id of selectedNoteIds) {
        await updateNote(id, { category: categoryName });
      }
      clearSelection();
    },
    [selectedNoteIds, updateNote, clearSelection]
  );

  // Labels
  const createLabel = useCallback(async (name: string): Promise<Label | null> => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const existing = labels.find((l) => l.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing;

    const newLabel: Label = {
      id: 'label-' + Date.now() + '-' + Math.random().toString(36).substring(2, 5),
      name: trimmed,
      createdAt: Date.now(),
    };
    await saveLabelToDB(newLabel);
    setLabels((prev) => [...prev, newLabel].sort((a, b) => a.name.localeCompare(b.name)));
    return newLabel;
  }, [labels]);

  const deleteLabel = useCallback(
    async (id: string, name: string) => {
      await deleteLabelFromDB(id, name);
      setLabels((prev) => prev.filter((l) => l.id !== id));
      setNotes((prev) =>
        prev.map((n) => ({
          ...n,
          labels: n.labels.filter((l) => l !== name),
        }))
      );
      if (selectedLabel === name) {
        setCurrentFilter('notes');
      }
    },
    [selectedLabel, setCurrentFilter]
  );

  const renameLabel = useCallback(
    async (id: string, oldName: string, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed || trimmed === oldName) return;
      await renameLabelInDB(id, oldName, trimmed);
      setLabels((prev) =>
        prev.map((l) => (l.id === id ? { ...l, name: trimmed } : l))
      );
      setNotes((prev) =>
        prev.map((n) => ({
          ...n,
          labels: n.labels.map((l) => (l === oldName ? trimmed : l)),
        }))
      );
      if (selectedLabel === oldName) {
        setSelectedLabel(trimmed);
      }
    },
    [selectedLabel]
  );

  const deleteAllNotesFromLabel = useCallback(
    async (labelName: string, permanent: boolean = false): Promise<number> => {
      const affected = await deleteNotesByLabelFromDB(labelName, permanent);
      const targetLower = labelName.trim().toLowerCase();
      const isBenchmark = targetLower === 'benchmark';
      setNotes((prev) => {
        if (permanent) {
          return prev.filter(
            (n) =>
              !(n.labels || []).some((l) => l.trim().toLowerCase() === targetLower) &&
              !(isBenchmark && n.isBenchmark)
          );
        } else {
          return prev.map((n) => {
            const hasLabel = (n.labels || []).some((l) => l.trim().toLowerCase() === targetLower);
            if (hasLabel || (isBenchmark && n.isBenchmark)) {
              return { ...n, isTrash: true, trashedAt: Date.now(), isPinned: false };
            }
            return n;
          });
        }
      });
      await refreshNotesList();
      return affected;
    },
    [refreshNotesList]
  );

  // Categories CRUD
  const createCategory = useCallback(
    async (name: string, color?: string, icon?: string): Promise<Category | null> => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const existing = categories.find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
      if (existing) return existing;

      const newCategory: Category = {
        id: 'cat-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        name: trimmed,
        color: color || '#3b82f6',
        icon: icon || '📁',
        createdAt: Date.now(),
      };
      await saveCategoryToDB(newCategory);
      setCategories((prev) => [...prev, newCategory].sort((a, b) => a.name.localeCompare(b.name)));
      return newCategory;
    },
    [categories]
  );

  const updateCategory = useCallback(
    async (id: string, updates: { name: string; color?: string; icon?: string }) => {
      const trimmed = updates.name.trim();
      if (!trimmed) return;
      const current = categories.find((c) => c.id === id);
      if (!current) return;

      const updated: Category = {
        ...current,
        name: trimmed,
        color: updates.color || current.color,
        icon: updates.icon || current.icon,
      };
      await saveCategoryToDB(updated);
      setCategories((prev) => prev.map((c) => (c.id === id ? updated : c)));

      if (current.name !== trimmed) {
        // Cascade rename to notes
        setNotes((prev) =>
          prev.map((n) => (n.category === current.name ? { ...n, category: trimmed } : n))
        );
        if (selectedCategory === current.name) {
          setSelectedCategory(trimmed);
        }
        if (defaultCategory && defaultCategory.toLowerCase() === current.name.toLowerCase()) {
          setDefaultCategory(trimmed);
        }
      }
    },
    [categories, selectedCategory, defaultCategory, setDefaultCategory]
  );

  const deleteCategory = useCallback(
    async (id: string, name: string) => {
      await deleteCategoryFromDB(id, name);
      setCategories((prev) => prev.filter((c) => c.id !== id));
      setNotes((prev) =>
        prev.map((n) => (n.category === name ? { ...n, category: null } : n))
      );
      if (selectedCategory === name) {
        setCurrentFilter('notes');
      }
      if (defaultCategory && defaultCategory.toLowerCase() === name.toLowerCase()) {
        setDefaultCategory(null);
      }
    },
    [selectedCategory, defaultCategory, setDefaultCategory, setCurrentFilter]
  );

  const deleteAllNotesFromCategory = useCallback(
    async (categoryName: string, permanent: boolean = false): Promise<number> => {
      const affected = await deleteNotesByCategoryFromDB(categoryName, permanent);
      const targetLower = categoryName.trim().toLowerCase();
      const isBenchmark = targetLower === 'benchmark';
      setNotes((prev) => {
        if (permanent) {
          return prev.filter(
            (n) =>
              (n.category || '').trim().toLowerCase() !== targetLower &&
              !(isBenchmark && (n.isBenchmark || (n.labels || []).some((l) => l.toLowerCase() === 'benchmark')))
          );
        } else {
          return prev.map((n) => {
            const catLower = (n.category || '').trim().toLowerCase();
            const matches =
              catLower === targetLower ||
              (isBenchmark && (n.isBenchmark || (n.labels || []).some((l) => l.toLowerCase() === 'benchmark')));
            if (matches) {
              return { ...n, isTrash: true, trashedAt: Date.now(), isPinned: false };
            }
            return n;
          });
        }
      });
      await refreshNotesList();
      return affected;
    },
    [refreshNotesList]
  );

  const isCategoryLocked = useCallback(
    (categoryNameOrId: string): boolean => {
      const q = categoryNameOrId.toLowerCase().trim();
      const cat = categories.find((c) => c.name.toLowerCase() === q || c.id === q);
      if (!cat || !cat.isLocked) return false;
      return (
        !isCategoryUnlockedInSession(cat.name) &&
        !unlockedCategoryNames.includes(cat.name.toLowerCase())
      );
    },
    [categories, unlockedCategoryNames]
  );

  const lockCategory = useCallback(
    async (categoryId: string, password: string, hint?: string) => {
      const cat = categories.find((c) => c.id === categoryId);
      if (!cat) return;
      const { hash, salt } = await hashCategoryPassword(password);
      const updated: Category = {
        ...cat,
        isLocked: true,
        lockPasswordHash: hash,
        lockSalt: salt,
        lockHint: hint?.trim() || undefined,
      };
      await saveCategoryToDB(updated);
      setCategories((prev) => prev.map((c) => (c.id === categoryId ? updated : c)));
      lockCategoryInSessionStore(cat.name);
      setUnlockedCategoryNames((prev) => prev.filter((n) => n !== cat.name.toLowerCase()));
    },
    [categories]
  );

  const removeCategoryLock = useCallback(
    async (categoryId: string, password: string): Promise<boolean> => {
      const cat = categories.find((c) => c.id === categoryId);
      if (!cat || !cat.isLocked || !cat.lockPasswordHash || !cat.lockSalt) return false;
      const isValid = await verifyCategoryPassword(password, cat.lockPasswordHash, cat.lockSalt);
      if (!isValid) return false;

      const updated: Category = {
        ...cat,
        isLocked: false,
        lockPasswordHash: undefined,
        lockSalt: undefined,
        lockHint: undefined,
      };
      await saveCategoryToDB(updated);
      setCategories((prev) => prev.map((c) => (c.id === categoryId ? updated : c)));
      lockCategoryInSessionStore(cat.name);
      setUnlockedCategoryNames((prev) => prev.filter((n) => n !== cat.name.toLowerCase()));
      return true;
    },
    [categories]
  );

  const unlockCategoryForSession = useCallback(
    async (categoryNameOrId: string, password: string): Promise<boolean> => {
      const q = categoryNameOrId.toLowerCase().trim();
      const cat = categories.find((c) => c.name.toLowerCase() === q || c.id === q);
      if (!cat || !cat.isLocked || !cat.lockPasswordHash || !cat.lockSalt) return false;
      const isValid = await verifyCategoryPassword(password, cat.lockPasswordHash, cat.lockSalt);
      if (!isValid) return false;

      unlockCategoryInSession(cat.name);
      setUnlockedCategoryNames((prev) =>
        Array.from(new Set([...prev, cat.name.toLowerCase()]))
      );
      return true;
    },
    [categories]
  );

  const relockCategoryInSession = useCallback(
    (categoryNameOrId: string) => {
      const q = categoryNameOrId.toLowerCase().trim();
      const cat = categories.find((c) => c.name.toLowerCase() === q || c.id === q);
      if (!cat) return;
      lockCategoryInSessionStore(cat.name);
      setUnlockedCategoryNames((prev) => prev.filter((n) => n !== cat.name.toLowerCase()));
    },
    [categories]
  );

  // Active Stopwatch tick interval (tracks real timestamps for 100% accuracy in background tabs/screens)
  useEffect(() => {
    if (!activeStopwatch || !activeStopwatch.isRunning) return;
    let lastTick = Date.now();
    const interval = setInterval(() => {
      const now = Date.now();
      const deltaSeconds = Math.max(1, Math.round((now - lastTick) / 1000));
      lastTick = now;

      setActiveStopwatch((prev) => {
        if (!prev || !prev.isRunning) return prev;
        return {
          ...prev,
          elapsedSeconds: prev.elapsedSeconds + deltaSeconds,
        };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [activeStopwatch?.isRunning]);

  const startReadingStopwatch = useCallback(
    (noteId: string, noteTitle?: string, category?: string | null) => {
      const note =
        notes.find((n) => n.id === noteId) ||
        (editingNote && editingNote.id === noteId ? editingNote : undefined);
      const title = noteTitle || note?.title || 'Untitled Note';
      const cat = category !== undefined ? category : (note?.category || null);
      setActiveStopwatch({
        noteId,
        noteTitle: title,
        category: cat,
        elapsedSeconds: 0,
        isRunning: true,
        startedAt: Date.now(),
      });
    },
    [notes, editingNote]
  );

  const pauseReadingStopwatch = useCallback(() => {
    setActiveStopwatch((prev) => (prev ? { ...prev, isRunning: false } : null));
  }, []);

  const resumeReadingStopwatch = useCallback(() => {
    setActiveStopwatch((prev) => (prev ? { ...prev, isRunning: true } : null));
  }, []);

  const stopAndSaveReadingStopwatch = useCallback(async (): Promise<ReadingSession | null> => {
    if (!activeStopwatch) return null;
    const current = activeStopwatch;
    const now = Date.now();
    const duration = current.elapsedSeconds;

    if (duration < 1) {
      setActiveStopwatch(null);
      return null;
    }

    const todayDateStr = new Date(now).toISOString().split('T')[0];
    const session: ReadingSession = {
      id: 'session-' + now + '-' + Math.random().toString(36).substring(2, 6),
      noteId: current.noteId,
      noteTitle: current.noteTitle,
      category: current.category || null,
      durationSeconds: duration,
      startedAt: current.startedAt,
      endedAt: now,
      dateStr: todayDateStr,
    };

    await saveReadingSessionToDB(session);
    setReadingSessions((prev) => [session, ...prev]);
    setActiveStopwatch(null);

    const existing =
      notes.find((n) => n.id === current.noteId) ||
      (editingNote && editingNote.id === current.noteId ? editingNote : undefined) ||
      (await getNoteByIdFromDB(current.noteId));

    if (existing) {
      const updated = {
        ...existing,
        totalReadingTime: (existing.totalReadingTime || 0) + duration,
      };
      await saveNoteToDB(updated);
      setNotes((prev) => prev.map((n) => (n.id === current.noteId ? updated : n)));
      setEditingNote((prev) => (prev && prev.id === current.noteId ? updated : prev));
    }

    return session;
  }, [activeStopwatch, notes, editingNote]);

  const discardReadingStopwatch = useCallback(() => {
    setActiveStopwatch(null);
  }, []);

  const deleteReadingSession = useCallback(
    async (sessionId: string) => {
      const session = readingSessions.find((s) => s.id === sessionId);
      if (!session) return;
      await deleteReadingSessionFromDB(sessionId);
      setReadingSessions((prev) => prev.filter((s) => s.id !== sessionId));

      setNotes((prev) =>
        prev.map((n) => {
          if (n.id === session.noteId && n.totalReadingTime) {
            const newTotal = Math.max(0, n.totalReadingTime - session.durationSeconds);
            const updated = { ...n, totalReadingTime: newTotal };
            saveNoteToDB(updated);
            return updated;
          }
          return n;
        })
      );
    },
    [readingSessions]
  );

  const updateReadingSession = useCallback(
    async (sessionId: string, newDurationSeconds: number) => {
      const session = readingSessions.find((s) => s.id === sessionId);
      if (!session) return;
      const sanitized = Math.max(0, Math.round(newDurationSeconds));
      const diff = sanitized - session.durationSeconds;
      const updatedSession: ReadingSession = {
        ...session,
        durationSeconds: sanitized,
      };

      await saveReadingSessionToDB(updatedSession);
      setReadingSessions((prev) => prev.map((s) => (s.id === sessionId ? updatedSession : s)));

      if (diff !== 0) {
        setNotes((prev) =>
          prev.map((n) => {
            if (n.id === session.noteId) {
              const newTotal = Math.max(0, (n.totalReadingTime || 0) + diff);
              const updated = { ...n, totalReadingTime: newTotal };
              saveNoteToDB(updated);
              return updated;
            }
            return n;
          })
        );
      }
    },
    [readingSessions]
  );

  const updateNoteReadingTime = useCallback(
    async (noteId: string, newTotalSeconds: number) => {
      const sanitizedSeconds = Math.max(0, Math.round(newTotalSeconds));

      // 1. Update Note's totalReadingTime
      setNotes((prev) =>
        prev.map((n) => {
          if (n.id === noteId) {
            const updated = { ...n, totalReadingTime: sanitizedSeconds };
            saveNoteToDB(updated);
            return updated;
          }
          return n;
        })
      );

      // 2. Synchronize reading sessions to match the new duration
      const noteSessions = readingSessions.filter((s) => s.noteId === noteId);
      if (sanitizedSeconds === 0) {
        for (const s of noteSessions) {
          await deleteReadingSessionFromDB(s.id);
        }
        setReadingSessions((prev) => prev.filter((s) => s.noteId !== noteId));
      } else if (noteSessions.length === 0) {
        // Create an initial session representing this reading time
        const targetNote = notes.find((n) => n.id === noteId);
        const nowTime = Date.now();
        const newSession: ReadingSession = {
          id: `session_manual_${nowTime}_${Math.random().toString(36).slice(2, 7)}`,
          noteId,
          noteTitle: targetNote?.title || 'Untitled Note',
          category: targetNote?.category || null,
          durationSeconds: sanitizedSeconds,
          startedAt: nowTime - sanitizedSeconds * 1000,
          endedAt: nowTime,
          dateStr: new Date(nowTime).toISOString().split('T')[0],
        };
        await saveReadingSessionToDB(newSession);
        setReadingSessions((prev) => [newSession, ...prev]);
      } else {
        const currentSum = noteSessions.reduce((acc, s) => acc + s.durationSeconds, 0);
        const diff = sanitizedSeconds - currentSum;
        if (diff !== 0) {
          // Adjust the latest session
          const sorted = [...noteSessions].sort((a, b) => b.endedAt - a.endedAt);
          const mostRecent = sorted[0];
          const newDuration = Math.max(1, mostRecent.durationSeconds + diff);
          const updatedSession: ReadingSession = {
            ...mostRecent,
            durationSeconds: newDuration,
          };
          await saveReadingSessionToDB(updatedSession);
          setReadingSessions((prev) =>
            prev.map((s) => (s.id === mostRecent.id ? updatedSession : s))
          );
        }
      }
    },
    [readingSessions, notes]
  );

  const deleteNoteReadingStats = useCallback(
    async (noteId: string) => {
      // 1. Delete all reading sessions belonging to this note
      const sessionsToDelete = readingSessions.filter((s) => s.noteId === noteId);
      for (const s of sessionsToDelete) {
        await deleteReadingSessionFromDB(s.id);
      }
      setReadingSessions((prev) => prev.filter((s) => s.noteId !== noteId));

      // 2. Clear active stopwatch if running on this note
      setActiveStopwatch((prev) => (prev && prev.noteId === noteId ? null : prev));

      // 3. Reset note totalReadingTime to 0
      setNotes((prev) =>
        prev.map((n) => {
          if (n.id === noteId) {
            const updated = { ...n, totalReadingTime: 0 };
            saveNoteToDB(updated);
            return updated;
          }
          return n;
        })
      );
    },
    [readingSessions]
  );

  const clearAllReadingStats = useCallback(async () => {
    await clearAllReadingSessionsFromDB();
    setReadingSessions([]);
    setActiveStopwatch(null);
    setNotes((prev) =>
      prev.map((n) => {
        if (n.totalReadingTime) {
          const updated = { ...n, totalReadingTime: 0 };
          saveNoteToDB(updated);
          return updated;
        }
        return n;
      })
    );
  }, []);

  const getNoteReadingStats = useCallback(
    (noteId: string) => {
      const noteSessions = readingSessions.filter((s) => s.noteId === noteId);
      const sessionSeconds = noteSessions.reduce((acc, s) => acc + s.durationSeconds, 0);
      const targetNote = notes.find((n) => n.id === noteId);
      const totalSeconds =
        targetNote?.totalReadingTime !== undefined ? targetNote.totalReadingTime : sessionSeconds;
      const sessionCount = noteSessions.length;
      const lastReadAt = noteSessions.length > 0 ? noteSessions[0].endedAt : undefined;
      return { totalSeconds, sessionCount, lastReadAt };
    },
    [readingSessions, notes]
  );

  // Calendar (Google Calendar style Events & Tasks)
  const addCalendarItem = useCallback(
    async (itemData: Omit<CalendarItem, 'id' | 'createdAt' | 'updatedAt'>): Promise<CalendarItem> => {
      const now = Date.now();
      const id = (itemData.type === 'event' ? 'event-' : 'task-') + now + '-' + Math.random().toString(36).substring(2, 7);
      const newItem: CalendarItem = {
        ...itemData,
        id,
        createdAt: now,
        updatedAt: now,
      } as CalendarItem;

      await saveCalendarItemToDB(newItem);
      setCalendarItems((prev) => [newItem, ...prev]);
      return newItem;
    },
    []
  );

  const updateCalendarItem = useCallback(
    async (id: string, updates: Partial<CalendarItem>) => {
      setCalendarItems((prev) => {
        const target = prev.find((i) => i.id === id);
        if (!target) return prev;
        const updated = {
          ...target,
          ...updates,
          updatedAt: Date.now(),
        } as CalendarItem;
        saveCalendarItemToDB(updated);
        return prev.map((i) => (i.id === id ? updated : i));
      });
    },
    []
  );

  const deleteCalendarItem = useCallback(async (id: string) => {
    await deleteCalendarItemFromDB(id);
    setCalendarItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const toggleTaskComplete = useCallback(async (id: string) => {
    setCalendarItems((prev) => {
      const target = prev.find((i) => i.id === id && i.type === 'task') as CalendarTask | undefined;
      if (!target) return prev;
      const nextCompleted = !target.isCompleted;
      const updated: CalendarTask = {
        ...target,
        isCompleted: nextCompleted,
        completedAt: nextCompleted ? Date.now() : undefined,
        updatedAt: Date.now(),
      };
      saveCalendarItemToDB(updated);
      return prev.map((i) => (i.id === id ? updated : i));
    });
  }, []);

  const dismissReminderNotice = useCallback((id: string) => {
    setActiveReminderNotices((prev) => prev.filter((n) => n.id !== id));
  }, []);

  // Reminder Notification Monitoring
  const notifiedRemindersRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const checkReminders = () => {
      const now = Date.now();
      const newNotices: CalendarReminderNotice[] = [];

      // 1. Check Calendar Items (Events & Tasks)
      for (const item of calendarItems) {
        if (item.reminderMinutes === undefined || item.reminderMinutes < 0) continue;
        if (item.type === 'task' && item.isCompleted) continue;

        let targetTimeMs: number | null = null;
        if (item.type === 'event') {
          const timePart = item.startTime || (item.isAllDay ? '09:00' : '00:00');
          const [hours, minutes] = timePart.split(':').map(Number);
          const [y, m, d] = item.startDate.split('-').map(Number);
          const eventDate = new Date(y, m - 1, d, hours || 0, minutes || 0, 0);
          targetTimeMs = eventDate.getTime() - item.reminderMinutes * 60 * 1000;
        } else {
          const timePart = item.dueTime || '09:00';
          const [hours, minutes] = timePart.split(':').map(Number);
          const [y, m, d] = item.dueDate.split('-').map(Number);
          const taskDate = new Date(y, m - 1, d, hours || 0, minutes || 0, 0);
          targetTimeMs = taskDate.getTime() - item.reminderMinutes * 60 * 1000;
        }

        if (targetTimeMs) {
          const diffMs = now - targetTimeMs;
          if (diffMs >= 0 && diffMs <= 180000) {
            const noticeKey = `${item.id}-${targetTimeMs}`;
            if (!notifiedRemindersRef.current.has(noticeKey)) {
              notifiedRemindersRef.current.add(noticeKey);
              newNotices.push({
                id: noticeKey,
                title: item.title,
                timeStr: new Date(targetTimeMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                itemType: item.type,
                color: item.color,
                itemId: item.id,
              });

              if ('Notification' in window && Notification.permission === 'granted') {
                try {
                  new Notification(`⏰ Calendar Reminder: ${item.title}`, {
                    body: item.description || `${item.type === 'event' ? 'Event' : 'Task'} scheduled now`,
                    icon: '/favicon.ico',
                  });
                } catch {
                  // ignore
                }
              }
            }
          }
        }
      }

      // 2. Check Note reminders
      for (const note of notes) {
        if (!note.reminder || note.isTrash || note.isArchived) continue;
        const reminderTime = new Date(note.reminder).getTime();
        const diffMs = now - reminderTime;
        if (diffMs >= 0 && diffMs <= 180000) {
          const noticeKey = `note-${note.id}-${reminderTime}`;
          if (!notifiedRemindersRef.current.has(noticeKey)) {
            notifiedRemindersRef.current.add(noticeKey);
            newNotices.push({
              id: noticeKey,
              title: note.title || 'Untitled Note',
              timeStr: new Date(reminderTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              itemType: 'note',
              color: '#f59e0b',
              itemId: note.id,
            });

            if ('Notification' in window && Notification.permission === 'granted') {
              try {
                new Notification(`🔔 Note Reminder: ${note.title || 'Untitled Note'}`, {
                  body: note.content ? note.content.slice(0, 100) : 'Reminder set for this note',
                  icon: '/favicon.ico',
                });
              } catch {
                // ignore
              }
            }
          }
        }
      }

      if (newNotices.length > 0) {
        setActiveReminderNotices((prev) => [...newNotices, ...prev]);
      }
    };

    checkReminders();
    const interval = setInterval(checkReminders, 25000);
    return () => clearInterval(interval);
  }, [calendarItems, notes]);

  // Backup & Import (ZIP and Intelligent Reconciliation)
  const exportDataZip = useCallback(async () => {
    await exportBackupZip();
  }, []);

  const exportDataJSON = exportDataZip; // Default export to ZIP with images and files bundled!

  const importDataSmart = useCallback(
    async (file: File): Promise<ImportResult> => {
      const result = await importBackupSmart(file);
      if (result.success) {
        await initLocalMediaCache().catch(() => {});
        await loadInitialData();
        if (result.importedNoteId) {
          const freshNotes = await getAllNotesFromDB();
          const target = freshNotes.find((n) => n.id === result.importedNoteId);
          if (target) {
            setEditingNote(target);
          }
        }
      }
      setImportSummary(result);
      return result;
    },
    [loadInitialData, setEditingNote]
  );

  const importDataJSON = useCallback(
    async (jsonString: string): Promise<boolean> => {
      const blob = new Blob([jsonString], { type: 'application/json' });
      const file = new File([blob], 'backup.json', { type: 'application/json' });
      const res = await importDataSmart(file);
      return res.success;
    },
    [importDataSmart]
  );

  const value = useMemo(
    () => ({
      notes,
      labels,
      categories,
      readingSessions,
      calendarItems,
      activeReminderNotices,
      activeStopwatch,
      isLoading,
      currentFilter,
      selectedLabel,
      selectedCategory,
      defaultCategory,
      searchQuery,
      layoutMode,
      darkMode,
      themeMode,
      fontSize,
      selectedNoteIds,
      editingNote,
      versionHistoryNote,
      isDrawingModalOpen,
      drawingNoteId,
      isLabelModalOpen,
      isCategoryModalOpen,
      localMediaFolder,
      isLocalFolderModalOpen,
      isSettingsOpen,
      setIsSettingsOpen,
      isGoogleDriveModalOpen,
      setIsGoogleDriveModalOpen,
      isPdfExportModalOpen,
      setIsPdfExportModalOpen,
      isJiraModalOpen,
      setIsJiraModalOpen,
      isSupportbenchModalOpen,
      setIsSupportbenchModalOpen,
      isExtractUrlModalOpen,
      setIsExtractUrlModalOpen,
      isAiChatModalOpen,
      setIsAiChatModalOpen,
      aiChatTargetNote,
      setAiChatTargetNote,
      openAiChatForNote,
      openGeneralAiChat,
      aiChatInitialTab,
      setAiChatInitialTab,
      bulkSummarizeInitialNoteIds,
      setBulkSummarizeInitialNoteIds,
      openBulkSummarize,
      isDateCompileModalOpen,
      setIsDateCompileModalOpen,
      isNotionTemplateModalOpen,
      setIsNotionTemplateModalOpen,
      isMergeNotesModalOpen,
      setIsMergeNotesModalOpen,
      isWebExportModalOpen,
      setIsWebExportModalOpen,
      isExcelExportModalOpen,
      setIsExcelExportModalOpen,
      isInstallModalOpen,
      setIsInstallModalOpen,
      canInstallPwa,
      isPwaInstalled,
      promptInstallPwa,
      sharingNote,
      setSharingNote,
      currentPage,
      pageSize,
      totalPages,
      totalNotesCount,
      totalActiveNotesCount,
      unconnectedCount,
      hubTrees,
      hideSubnotesFromFeed,
      setHideSubnotesFromFeed,
      mapFocusNoteId,
      setMapFocusNoteId,
      openInKnowledgeMap,
      toggleHubNote,
      connectNotes,
      disconnectNotes,
      refreshStructureData,
      categoryCounts,
      setCurrentPage,
      setPageSize,
      getNoteById,
      resolveNoteByTitleOrId,
      resolveOrCreateLinkedNote,
      getChildNotes,
      refreshNotesList,
      databaseStats,
      refreshDatabaseStats,
      runBenchmarkGeneration,
      clearBenchmarkNotes,
      setCurrentFilter,
      setSearchQuery,
      setLayoutMode,
      setDarkMode,
      setThemeMode,
      setFontSize,
      setDefaultCategory,
      setEditingNote,
      setVersionHistoryNote,
      restoreNoteVersion,
      createNoteSnapshot,
      deleteNoteVersion,
      startReadingStopwatch,
      pauseReadingStopwatch,
      resumeReadingStopwatch,
      stopAndSaveReadingStopwatch,
      discardReadingStopwatch,
      deleteReadingSession,
      updateReadingSession,
      updateNoteReadingTime,
      deleteNoteReadingStats,
      clearAllReadingStats,
      getNoteReadingStats,
      setIsDrawingModalOpen,
      setIsLabelModalOpen,
      setIsCategoryModalOpen,
      setLocalMediaFolder,
      setIsLocalFolderModalOpen,
      toggleSelectNote,
      clearSelection,
      selectAllNotes,
      addNote,
      updateNote,
      togglePinNote,
      toggleArchiveNote,
      trashNote,
      restoreNote,
      deleteNotePermanently,
      emptyTrash,
      duplicateNote,
      reorderNotes,
      batchDuplicate,
      batchColor,
      batchArchive,
      batchTrash,
      batchDeletePermanently,
      batchAddLabel,
      batchSetCategory,
      createLabel,
      deleteLabel,
      renameLabel,
      deleteAllNotesFromLabel,
      createCategory,
      updateCategory,
      deleteCategory,
      deleteAllNotesFromCategory,
      lockCategory,
      removeCategoryLock,
      unlockCategoryForSession,
      relockCategoryInSession,
      isCategoryLocked,
      unlockedCategoryNames,
      unlockCategoryModalTarget,
      setUnlockCategoryModalTarget,
      exportDataZip,
      exportDataJSON,
      importDataSmart,
      importDataJSON,
      importSummary,
      setImportSummary,
      addCalendarItem,
      updateCalendarItem,
      deleteCalendarItem,
      toggleTaskComplete,
      dismissReminderNotice,
    }),
    [
      notes,
      labels,
      categories,
      readingSessions,
      calendarItems,
      activeReminderNotices,
      activeStopwatch,
      isLoading,
      currentFilter,
      selectedLabel,
      selectedCategory,
      defaultCategory,
      searchQuery,
      layoutMode,
      darkMode,
      themeMode,
      fontSize,
      selectedNoteIds,
      editingNote,
      versionHistoryNote,
      isDrawingModalOpen,
      drawingNoteId,
      isLabelModalOpen,
      isCategoryModalOpen,
      localMediaFolder,
      isLocalFolderModalOpen,
      isSettingsOpen,
      isGoogleDriveModalOpen,
      isPdfExportModalOpen,
      setIsPdfExportModalOpen,
      isJiraModalOpen,
      setIsJiraModalOpen,
      isSupportbenchModalOpen,
      setIsSupportbenchModalOpen,
      isExtractUrlModalOpen,
      setIsExtractUrlModalOpen,
      isAiChatModalOpen,
      setIsAiChatModalOpen,
      aiChatTargetNote,
      openAiChatForNote,
      openGeneralAiChat,
      aiChatInitialTab,
      setAiChatInitialTab,
      bulkSummarizeInitialNoteIds,
      setBulkSummarizeInitialNoteIds,
      openBulkSummarize,
      isDateCompileModalOpen,
      setIsDateCompileModalOpen,
      isNotionTemplateModalOpen,
      setIsNotionTemplateModalOpen,
      isMergeNotesModalOpen,
      setIsMergeNotesModalOpen,
      isWebExportModalOpen,
      setIsWebExportModalOpen,
      isExcelExportModalOpen,
      setIsExcelExportModalOpen,
      isInstallModalOpen,
      canInstallPwa,
      isPwaInstalled,
      promptInstallPwa,
      sharingNote,
      setSharingNote,
      unconnectedCount,
      hubTrees,
      hideSubnotesFromFeed,
      setHideSubnotesFromFeed,
      mapFocusNoteId,
      openInKnowledgeMap,
      toggleHubNote,
      connectNotes,
      disconnectNotes,
      refreshStructureData,
      getNoteById,
      resolveNoteByTitleOrId,
      resolveOrCreateLinkedNote,
      getChildNotes,
      refreshNotesList,
      setCurrentFilter,
      setSearchQuery,
      setLayoutMode,
      setDarkMode,
      setThemeMode,
      setFontSize,
      setDefaultCategory,
      setEditingNote,
      setVersionHistoryNote,
      restoreNoteVersion,
      createNoteSnapshot,
      deleteNoteVersion,
      startReadingStopwatch,
      pauseReadingStopwatch,
      resumeReadingStopwatch,
      stopAndSaveReadingStopwatch,
      discardReadingStopwatch,
      deleteReadingSession,
      updateReadingSession,
      updateNoteReadingTime,
      deleteNoteReadingStats,
      clearAllReadingStats,
      getNoteReadingStats,
      setIsDrawingModalOpen,
      setIsLabelModalOpen,
      setIsCategoryModalOpen,
      setLocalMediaFolder,
      setIsLocalFolderModalOpen,
      setIsSettingsOpen,
      toggleSelectNote,
      clearSelection,
      selectAllNotes,
      addNote,
      updateNote,
      togglePinNote,
      toggleArchiveNote,
      trashNote,
      restoreNote,
      deleteNotePermanently,
      emptyTrash,
      duplicateNote,
      reorderNotes,
      batchDuplicate,
      batchColor,
      batchArchive,
      batchTrash,
      batchDeletePermanently,
      batchAddLabel,
      batchSetCategory,
      createLabel,
      deleteLabel,
      renameLabel,
      deleteAllNotesFromLabel,
      createCategory,
      updateCategory,
      deleteCategory,
      deleteAllNotesFromCategory,
      lockCategory,
      removeCategoryLock,
      unlockCategoryForSession,
      relockCategoryInSession,
      isCategoryLocked,
      unlockedCategoryNames,
      unlockCategoryModalTarget,
      exportDataZip,
      exportDataJSON,
      importDataSmart,
      importDataJSON,
      importSummary,
      addCalendarItem,
      updateCalendarItem,
      deleteCalendarItem,
      toggleTaskComplete,
      dismissReminderNotice,
    ]
  );

  return <KeepContext.Provider value={value}>{children}</KeepContext.Provider>;
}

export function useKeep() {
  const context = useContext(KeepContext);
  if (!context) {
    throw new Error('useKeep must be used within a KeepProvider');
  }
  return context;
}
