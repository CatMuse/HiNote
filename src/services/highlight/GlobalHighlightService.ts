import { TFile, App } from 'obsidian';
import { HighlightInfo, ScannedHighlight, isFileComment } from '../../types/highlight';
import { HighlightService } from '../HighlightService';
import { HighlightRepository } from '../../repositories/HighlightRepository';

export interface HighlightLoadResult {
    highlights: HighlightInfo[];
    failedFiles: string[];
}

/**
 * 全局高亮服务
 * 负责加载和处理所有文件的高亮
 * 
 * 职责：
 * - 加载所有文件的高亮数据
 * - 按路径或关键词搜索高亮
 * - 使用缓存优化性能
 * - 对高亮进行排序
 */
export class GlobalHighlightService {
    private app: App;
    private highlightService: HighlightService;
    private highlightRepository: HighlightRepository;
    
    constructor(
        app: App,
        highlightService: HighlightService,
        highlightRepository: HighlightRepository
    ) {
        this.app = app;
        this.highlightService = highlightService;
        this.highlightRepository = highlightRepository;
    }
    
    async updateAllHighlights(searchTerm = '', searchType = ''): Promise<HighlightInfo[]> {
        return (await this.loadHighlights(searchTerm, searchType)).highlights;
    }

    /** Diagnostics belong to each result, so overlapping views cannot overwrite them. */
    async loadHighlights(searchTerm = '', searchType = ''): Promise<HighlightLoadResult> {
        const byPath = searchType === 'path';
        const search = searchTerm.toLowerCase();
        const groups = new Map<string, ScannedHighlight[]>();
        const add = (highlight: ScannedHighlight) => {
            if (byPath && search && !highlight.filePath.toLowerCase().includes(search)) return;
            const group = groups.get(highlight.filePath);
            if (group) group.push(highlight);
            else groups.set(highlight.filePath, [highlight]);
        };
        if (!byPath && searchTerm) {
            (await this.highlightService.searchHighlightsFromIndex(searchTerm)).forEach(add);
        } else {
            const cached = this.highlightService.getAllHighlightsFromCache();
            if (cached !== null) cached.forEach(add);
            else {
                for (const { highlights } of await this.highlightService.getAllHighlights()) highlights.forEach(add);
            }
        }
        const failedFiles = new Set(this.highlightService.getFailedHighlightFiles()
            .filter(path => !byPath || !search || path.toLowerCase().includes(search)));
        const result: HighlightInfo[] = [];
        for (const [path, highlights] of groups) {
            const file = this.app.vault.getAbstractFileByPath(path);
            if (!(file instanceof TFile) || !this.highlightService.shouldProcessFile(file)) continue;
            try {
                const records = await this.highlightRepository.getFileHighlights(path);
                const merged = this.highlightService.mergeHighlightsWithComments(highlights, records, file);
                for (const highlight of merged) {
                    if (!byPath && searchTerm && isFileComment(highlight)) continue;
                    result.push(highlight);
                }
            } catch (error) {
                // Never substitute empty records: unreadable annotations must
                // remain protected from accidental edits and overwrites.
                failedFiles.add(path);
                console.error('[HiNote] Could not load highlights for file:', path, error);
            }
        }
        return { highlights: this.sortHighlights(result), failedFiles: [...failedFiles] };
    }

    /**
     * 对高亮进行稳定排序
     * 排序规则：
     * 1. 按文件路径字母顺序
     * 2. 同一文件内按位置（position 字段）
     * 3. 文件批注排在文件最前面
     */
    private sortHighlights(highlights: HighlightInfo[]): HighlightInfo[] {
        return highlights.sort((a, b) => {
            // 获取文件路径
            const pathA = a.filePath || '';
            const pathB = b.filePath || '';
            
            // 先按文件路径排序
            if (pathA !== pathB) {
                return pathA.localeCompare(pathB);
            }
            
            // 同一文件内，文件批注排在前面
            if (isFileComment(a) && !isFileComment(b)) return -1;
            if (!isFileComment(a) && isFileComment(b)) return 1;
            
            // 类型相同时按位置排序
            // position 是文本在文档中的位置（数字）
            if (a.position !== undefined && b.position !== undefined) {
                if (a.position !== b.position) {
                    return a.position - b.position;
                }
            }
            
            // 如果位置相同或没有位置信息，按创建时间排序
            if (a.createdAt !== undefined && b.createdAt !== undefined) {
                if (a.createdAt !== b.createdAt) {
                    return a.createdAt - b.createdAt;
                }
            }
            
            // 最后按 ID 排序（保证稳定性）
            const idA = a.id || '';
            const idB = b.id || '';
            return idA.localeCompare(idB);
        });
    }
}
