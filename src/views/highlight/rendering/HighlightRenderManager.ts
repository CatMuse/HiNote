import { HighlightInfo, CommentItem, isFileComment } from '../../../types/highlight';
import { HighlightCard, defaultHighlightCardRegistry } from '../../../components/highlight';
import { SelectionManager } from '../../selection';
import { TFile } from 'obsidian';
import type CommentPlugin from '../../../../main';
import { t } from '../../../i18n';
import { renderFileCommentSection, sortFileCommentsByNewest } from './FileCommentSection';

/**
 * 高亮渲染管理器
 * 负责高亮卡片的渲染和显示
 */
export class HighlightRenderManager {
    private static readonly MASONRY_MIN_COLUMN_WIDTH = 250;
    private static readonly MASONRY_GAP = 8;

    private container: HTMLElement;
    private plugin: CommentPlugin;
    private searchInput: HTMLInputElement;
    private selectionManager: SelectionManager | null = null;  // 保存 SelectionManager 实例
    
    // 回调函数
    private onHighlightClick: ((h: HighlightInfo) => Promise<void>) | null = null;
    private onCommentAdd: ((element: HTMLElement, h: HighlightInfo) => void) | null = null;
    private onCommentEdit: ((element: HTMLElement, h: HighlightInfo, c: CommentItem) => void) | null = null;
    private onExport: ((h: HighlightInfo) => void) | null = null;
    private onAIResponse: ((h: HighlightInfo, content: string) => Promise<void>) | null = null;
    
    // 状态
    private currentFile: TFile | null = null;
    private isDraggedToMainView: boolean = false;
    private highlightsWithFlashcards: Set<string> = new Set();
    private currentBatch: number = 0;
    private fileComments: HighlightInfo[] = [];
    private showFileCommentSection = false;
    private renderSequence = 0;
    private resizeObserver: ResizeObserver | null = null;
    private resizeTimer: number | null = null;
    private resizeFrame: number | null = null;
    private lastMasonryColumnCount = 0;
    
    constructor(
        container: HTMLElement,
        plugin: CommentPlugin,
        searchInput: HTMLInputElement
    ) {
        this.container = container;
        this.plugin = plugin;
        this.searchInput = searchInput;
        this.startResizeObserver();
    }
    
    /**
     * 设置回调函数
     */
    setCallbacks(callbacks: {
        onHighlightClick?: (h: HighlightInfo) => Promise<void>;
        onCommentAdd?: (element: HTMLElement, h: HighlightInfo) => void;
        onCommentEdit?: (element: HTMLElement, h: HighlightInfo, c: CommentItem) => void;
        onExport?: (h: HighlightInfo) => void;
        onAIResponse?: (h: HighlightInfo, content: string) => Promise<void>;
    }) {
        if (callbacks.onHighlightClick) {
            this.onHighlightClick = callbacks.onHighlightClick;
        }
        if (callbacks.onCommentAdd) {
            this.onCommentAdd = callbacks.onCommentAdd;
        }
        if (callbacks.onCommentEdit) {
            this.onCommentEdit = callbacks.onCommentEdit;
        }
        if (callbacks.onExport) {
            this.onExport = callbacks.onExport;
        }
        if (callbacks.onAIResponse) {
            this.onAIResponse = callbacks.onAIResponse;
        }
    }
    
    /**
     * 更新状态
     */
    updateState(state: {
        currentFile?: TFile | null;
        isDraggedToMainView?: boolean;
        highlightsWithFlashcards?: Set<string>;
        currentBatch?: number;
        fileComments?: HighlightInfo[];
        showFileCommentSection?: boolean;
    }) {
        if (state.currentFile !== undefined) {
            this.currentFile = state.currentFile;
        }
        if (state.isDraggedToMainView !== undefined) {
            this.isDraggedToMainView = state.isDraggedToMainView;
        }
        if (state.highlightsWithFlashcards !== undefined) {
            this.highlightsWithFlashcards = state.highlightsWithFlashcards;
        }
        if (state.currentBatch !== undefined) {
            this.currentBatch = state.currentBatch;
        }
        if (state.fileComments !== undefined) {
            this.fileComments = state.fileComments;
        }
        if (state.showFileCommentSection !== undefined) {
            this.showFileCommentSection = state.showFileCommentSection;
        }
    }
    
    /**
     * 渲染高亮列表
     */
    renderHighlights(
        highlightsToRender: HighlightInfo[], 
        append = false,
        selectionManager?: SelectionManager
    ) {
        // 保存 SelectionManager 实例
        if (selectionManager) {
            this.selectionManager = selectionManager;
        }
        
        if (!append) {
            defaultHighlightCardRegistry.clearWithin(this.container);
            
            this.container.empty();
            this.currentBatch = 0;
            this.renderSequence = 0;
            
            // 清除多选状态
            if (this.selectionManager) {
                this.selectionManager.clearSelection();
            }

            if (this.showFileCommentSection) {
                const fileCommentsForSection = this.isDraggedToMainView
                    ? this.fileComments.filter(comment => comment.isDraft && !comment.recordId)
                    : this.fileComments;
                renderFileCommentSection(this.container, {
                    comments: fileCommentsForSection,
                    renderCard: (container, comment) => this.renderHighlightCard(container, comment, false)
                });
            }
        }

        const regularHighlights = this.showFileCommentSection
            ? highlightsToRender.filter(highlight => !isFileComment(highlight))
            : highlightsToRender;
        const savedFileComments = this.showFileCommentSection && this.isDraggedToMainView && !append
            ? sortFileCommentsByNewest(this.fileComments.filter(comment => isFileComment(comment) && !comment.isDraft && !!comment.recordId))
            : [];
        const masonryHighlights = [...savedFileComments, ...regularHighlights];

        if (masonryHighlights.length === 0) {
            const hasDraft = this.showFileCommentSection && this.fileComments.some(comment => comment.isDraft && !comment.recordId);
            if (append || hasDraft) return;
            this.renderEmptyState();
            return;
        }

        if (append) {
            this.container.querySelector<HTMLElement>('.highlight-empty-state')?.remove();
        }
        
        // 初始化选择功能
        if (this.selectionManager && !append) {
            this.selectionManager.initialize();
        }

        const highlightList = this.ensureHighlightList();
        this.syncMasonryColumns(highlightList);

        masonryHighlights.forEach((highlight) => {
            this.renderHighlightCard(this.getShortestMasonryColumn(highlightList), highlight);
        });
    }

    refreshCardMetadata(): void {
        defaultHighlightCardRegistry.refreshMetadataWithin(this.container);
    }

    private ensureHighlightList(): HTMLElement {
        let highlightList = this.container.querySelector<HTMLElement>('.highlight-list');
        if (!highlightList) {
            highlightList = this.container.createDiv({
                cls: "highlight-list"
            });
        }
        return highlightList;
    }

    private syncMasonryColumns(highlightList: HTMLElement): void {
        const expectedColumnCount = this.getMasonryColumnCount(highlightList);
        this.lastMasonryColumnCount = expectedColumnCount;
        const columns = this.getMasonryColumns(highlightList);
        if (columns.length === expectedColumnCount) {
            return;
        }

        const cards = Array.from(highlightList.querySelectorAll<HTMLElement>('.highlight-card'))
            .sort((a, b) => Number(a.dataset.masonryOrder || 0) - Number(b.dataset.masonryOrder || 0));
        highlightList.empty();

        for (let index = 0; index < expectedColumnCount; index++) {
            highlightList.createDiv({
                cls: 'highlight-masonry-column'
            });
        }

        cards.forEach(card => {
            this.getShortestMasonryColumn(highlightList).appendChild(card);
        });
    }

    private getMasonryColumnCount(highlightList: HTMLElement): number {
        const width = highlightList.clientWidth || this.container.clientWidth;
        // Obsidian collapses inactive tabs to zero width. Treating that as a
        // real measurement rebuilds the masonry into one column while hidden,
        // so the next activation visibly flashes before ResizeObserver restores
        // the actual column count.
        if (width <= 0) {
            return Math.max(
                1,
                this.lastMasonryColumnCount,
                this.getMasonryColumns(highlightList).length
            );
        }
        return Math.max(
            1,
            Math.floor((width + HighlightRenderManager.MASONRY_GAP) / (HighlightRenderManager.MASONRY_MIN_COLUMN_WIDTH + HighlightRenderManager.MASONRY_GAP))
        );
    }

    private getMasonryColumns(highlightList: HTMLElement): HTMLElement[] {
        return Array.from(highlightList.querySelectorAll<HTMLElement>('.highlight-masonry-column'));
    }

    private getShortestMasonryColumn(highlightList: HTMLElement): HTMLElement {
        const columns = this.getMasonryColumns(highlightList);
        if (columns.length === 0) {
            this.syncMasonryColumns(highlightList);
            return this.getMasonryColumns(highlightList)[0];
        }

        return columns.reduce((shortest, column) => {
            return column.scrollHeight < shortest.scrollHeight ? column : shortest;
        }, columns[0]);
    }

    private startResizeObserver(): void {
        this.resizeObserver = new ResizeObserver(() => {
            this.scheduleMasonryReflow();
        });
        this.resizeObserver.observe(this.container);
    }

    private scheduleMasonryReflow(): void {
        this.cancelScheduledReflow();

        const highlightList = this.container.querySelector<HTMLElement>('.highlight-list');
        const width = highlightList?.clientWidth || this.container.clientWidth;
        if (width > 0 && this.lastMasonryColumnCount <= 1 && typeof window.requestAnimationFrame === 'function') {
            this.resizeFrame = window.requestAnimationFrame(() => {
                this.resizeFrame = null;
                this.reflowMasonryIfColumnCountChanged();
            });
            return;
        }

        this.resizeTimer = window.setTimeout(() => {
            this.resizeTimer = null;
            this.reflowMasonryIfColumnCountChanged();
        }, 120);
    }

    private cancelScheduledReflow(): void {
        if (this.resizeTimer !== null) {
            window.clearTimeout(this.resizeTimer);
            this.resizeTimer = null;
        }
        if (this.resizeFrame !== null) {
            window.cancelAnimationFrame(this.resizeFrame);
            this.resizeFrame = null;
        }
    }

    private reflowMasonryIfColumnCountChanged(): void {
        const highlightList = this.container.querySelector<HTMLElement>('.highlight-list');
        if (!highlightList) return;

        const nextColumnCount = this.getMasonryColumnCount(highlightList);
        if (nextColumnCount === this.lastMasonryColumnCount) {
            return;
        }

        this.syncMasonryColumns(highlightList);
    }
    
    /**
     * 渲染单个高亮卡片
     */
    private renderHighlightCard(container: HTMLElement, highlight: HighlightInfo, masonry = true) {
        // 在具体文件视图下，确保高亮有 filePath
        if (this.currentFile && !highlight.filePath) {
            highlight.filePath = this.currentFile.path;
        }

        const highlightCard = new HighlightCard(
            container,
            highlight,
            this.plugin,
            {
                onHighlightClick: async (h: HighlightInfo) => {
                    if (this.onHighlightClick) {
                        await this.onHighlightClick(h);
                    }
                },
                onCommentAdd: (h: HighlightInfo) => {
                    if (this.onCommentAdd) {
                        this.onCommentAdd(highlightCard.getElement(), h);
                    }
                },
                onExport: (h: HighlightInfo) => {
                    if (this.onExport) {
                        this.onExport(h);
                    }
                },
                onCommentEdit: (h: HighlightInfo, c: CommentItem) => {
                    if (this.onCommentEdit) {
                        this.onCommentEdit(highlightCard.getElement(), h, c);
                    }
                },
                onAIResponse: async (content: string) => {
                    if (this.onAIResponse) {
                        await this.onAIResponse(highlight, content);
                    }
                }
            },
            this.isDraggedToMainView,
            // 当显示全部高亮时（currentFile 为 null），使用高亮的 fileName，否则使用当前文件名
            this.currentFile === null ? highlight.fileName : this.currentFile.basename,
            this.selectionManager ?? undefined,  // 传入 SelectionManager 实例，null 转为 undefined
            defaultHighlightCardRegistry
        );
        
        // 如果高亮已经创建了闪卡，立即更新UI状态
        if (highlight.id && this.highlightsWithFlashcards.has(highlight.id)) {
            window.setTimeout(() => {
                if (highlight.id) {
                    defaultHighlightCardRegistry.updateCardUIByHighlightId(highlight.id);
                }
            }, 0);
        }

        // 根据位置更新样式
        const cardElement = highlightCard.getElement();
        if (isFileComment(highlight) && !highlight.recordId) {
            cardElement.classList.add('file-comment-draft-card');
        }
        if (masonry) {
            cardElement.dataset.masonryOrder = String(this.renderSequence++);
        }
        if (this.isDraggedToMainView) {
            cardElement.classList.add('in-main-view');
            // 找到文本内容元素并移除点击提示
            const textContent = cardElement.querySelector('.highlight-text-content');
            if (textContent) {
                textContent.removeAttribute('title');
            }
        } else {
            cardElement.classList.remove('in-main-view');
        }
    }
    
    /**
     * 渲染空状态
     */
    private renderEmptyState() {
        // 检查是否有搜索内容
        const hasSearchTerm = this.searchInput && this.searchInput.value.trim() !== '';
        
        this.container.createDiv({
            cls: "highlight-empty-state",
            text: hasSearchTerm 
                ? t("No matching highlights found for your search.")
                : t("The current document has no highlighted content.")
        });
    }
    
    /**
     * 清空容器
     */
    clear() {
        this.cancelScheduledReflow();
        defaultHighlightCardRegistry.clearWithin(this.container);
        this.container.empty();
    }

    destroy(): void {
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        this.clear();
        this.lastMasonryColumnCount = 0;
    }
    
    /**
     * 获取当前批次
     */
    getCurrentBatch(): number {
        return this.currentBatch;
    }
    
    /**
     * 设置当前批次
     */
    setCurrentBatch(batch: number) {
        this.currentBatch = batch;
    }
}
