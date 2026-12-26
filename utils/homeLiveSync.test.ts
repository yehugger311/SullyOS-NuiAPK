import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { CharHomeProfile, CharacterProfile } from '../types';
import { buildHomeLifeSection, applyMergedHomeEvents, isHomeLiveSyncEnabled } from './homeLiveSync';
import { DB } from './db';
import { recordHomeLifeEvent } from './homeOps';
import { announceChatGen, CHAT_GEN_EVENTS } from './chatGenEvents';

vi.mock('./db', () => ({ DB: { getHomeProfile: vi.fn() } }));
vi.mock('./homeOps', () => ({ recordHomeLifeEvent: vi.fn() }));
vi.mock('./chatGenEvents', () => ({ CHAT_GEN_EVENTS: { homeUpdated: 'chat-gen-home-updated' }, announceChatGen: vi.fn() }));

const char = (homeLiveSync?: boolean): CharacterProfile => ({
    id: 'home-live-sync-char', name: '测试角色', avatar: '', description: '', systemPrompt: '', memories: [],
    ...(homeLiveSync === undefined ? {} : { homeLiveSync }),
});

const home: CharHomeProfile = {
    charId: 'home-live-sync-char', generatedAt: 1,
    rooms: [{ id: 'r1', name: '厨房', icon: '🍳', items: [{ id: 'i1', name: '牛奶', kind: 'consumable', icon: '🥛' }] }],
    supplies: [{ id: 's1', name: '纸巾', icon: '🧻', level: 'plenty', baselineAt: 1 }],
};

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(DB.getHomeProfile).mockResolvedValue(home);
    vi.mocked(recordHomeLifeEvent).mockResolvedValue(null);
});

describe('栖居搭车情绪评估（独立开关）', () => {
    it('开关默认关闭，prompt 与落地都不动', async () => {
        expect(isHomeLiveSyncEnabled(char())).toBe(false);
        expect(await buildHomeLifeSection(char())).toBe('');
        await applyMergedHomeEvents([{ type: 'buy', name: '咖啡' }], char());
        expect(recordHomeLifeEvent).not.toHaveBeenCalled();
    });

    it('开关开但没有住所档案时静默跳过，不凭空造物', async () => {
        vi.mocked(DB.getHomeProfile).mockResolvedValue(null);
        expect(await buildHomeLifeSection(char(true))).toBe('');
    });

    it('开关开且有档案时追加极简 homeEvents 输出段', async () => {
        const section = await buildHomeLifeSection(char(true));
        expect(section).toContain('homeEvents');
        expect(section).toContain('牛奶');
        expect(section).toContain('纸巾');
        expect(section).toContain('Omit homeEvents entirely');
    });

    it('落地只认合法事件类型，按天+类型+名称生成稳定幂等 eventId', async () => {
        await applyMergedHomeEvents([
            { type: 'buy', name: '咖啡', roomName: '厨房', kind: 'consumable' },
            { type: 'consume', name: '牛奶' },
            { type: 'hack', name: '非法' },
            { type: 'buy', name: '' },
        ], char(true));
        expect(recordHomeLifeEvent).toHaveBeenCalledTimes(2);
        const first = vi.mocked(recordHomeLifeEvent).mock.calls[0];
        expect(first[0]).toBe('home-live-sync-char');
        expect(first[1]).toEqual({ type: 'buy', name: '咖啡', roomName: '厨房', kind: 'consumable' });
        expect(first[2].source).toBe('chat');
        expect(first[2].eventId).toMatch(/^home-eval:\d{4}-\d{2}-\d{2}:buy:咖啡$/);
        const second = vi.mocked(recordHomeLifeEvent).mock.calls[1];
        expect(second[1]).toEqual({ type: 'consume', name: '牛奶' });
    });

    it('日程开关不影响栖居搭车，完全独立', async () => {
        const c = { ...char(true), scheduleFeatureEnabled: false };
        expect(await buildHomeLifeSection(c)).toContain('homeEvents');
    });

    it('落地有真实变动才派发 homeUpdated 提醒，无变化静默', async () => {
        vi.mocked(recordHomeLifeEvent).mockResolvedValueOnce({
            profile: home, changed: true, summary: '购买了咖啡（厨房 消耗品）',
        }).mockResolvedValueOnce({
            profile: home, changed: false, summary: '',
        });
        await applyMergedHomeEvents([
            { type: 'buy', name: '咖啡' },
            { type: 'consume', name: '不存在的牛奶' },
        ], char(true));
        expect(announceChatGen).toHaveBeenCalledTimes(1);
        expect(announceChatGen).toHaveBeenCalledWith(CHAT_GEN_EVENTS.homeUpdated, {
            charId: 'home-live-sync-char', charName: '测试角色', summary: '购买了咖啡（厨房 消耗品）',
        });
    });
});
