import { App, TFile, Notice } from "obsidian";
import { HighlightInfo, CommentItem } from "../../../types/highlight";
import { ExportService } from "../../../services/ExportService";
import { t } from "../../../i18n";
import type { CardSettingsAccess, KnowledgeCardModal } from "../../../features/knowledge-card/KnowledgeCardModal";

/**
 * 导出管理器
 * 职责：
 * 1. 管理导出按钮的创建和事件
 * 2. 处理导出为笔记的逻辑
 * 3. 处理导出为图片的逻辑
 */
export class ExportManager {
    private disposed = false;
    private openRequest = 0;
    private cardModal: KnowledgeCardModal | null = null;
    constructor(
        private app: App,
        private exportService: ExportService,
        private cardSettings?: CardSettingsAccess
    ) {}

    /**
     * 处理导出按钮点击
     * @param currentFile 当前文件
     */
    async exportCurrentFile(currentFile: TFile | null): Promise<void> {
        if (!currentFile) {
            new Notice(t("Please open a file first."));
            return;
        }

        try {
            const newFile = await this.exportService.exportHighlightsToNote(currentFile);
            new Notice(t("Successfully exported highlights to: ") + newFile.path);
            
            // 打开新创建的文件
            const leaf = this.app.workspace.getLeaf();
            await leaf.openFile(newFile);
        } catch (error) {
            new Notice(t("Failed to export highlights: ") + error.message);
        }
    }

    /**
     * 导出高亮为图片
     * @param highlight 要导出的高亮
     */
    async exportHighlightAsImage(highlight: HighlightInfo & { comments?: CommentItem[] }): Promise<void> {
        try {
            const request = ++this.openRequest;
            const { KnowledgeCardModal } = await import('../../../features/knowledge-card/KnowledgeCardModal');
            if (this.disposed || request !== this.openRequest) return;
            this.cardModal?.close();
            this.cardModal = new KnowledgeCardModal(this.app, highlight, this.cardSettings);
            this.cardModal.open();
        } catch (error) {
            console.error('[ExportManager] Error exporting as image:', error);
            new Notice(t("Export failed: Failed to load necessary components."));
        }
    }

    /**
     * 销毁导出管理器
     */
    destroy(): void {
        this.disposed = true; this.openRequest++;
        this.cardModal?.close(); this.cardModal = null;
    }
}
