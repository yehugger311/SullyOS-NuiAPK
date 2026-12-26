/**
 * 个人二改：栖居搭车情绪评估（每轮从对话同步生活事件）。
 *
 * 背景：原版栖居住所只在手动生成 / 对话里显式 [[ACTION:HOME:...]] 标签时变化，
 * 平时「根本没变化、不会每轮更新新物品、不会从对话里更新」。本模块让它搭
 * 情绪评估（emotionApi）的车：一次评估调用里顺带输出 homeEvents 字段，
 * 落地复用 homeOps 的 eventId / recordedIds 幂等去重，零额外 API 调用。
 *
 * 与日程修订（scheduleRevision.merged）同构，但开关完全独立：
 *   - 由 char.homeLiveSync 单独控制，不绑日程开关；
 *   - 未单独设置栖居档案（无 CharHomeProfile）时静默跳过，不凭空造物；
 *   - 提示词极简，绝大多数闲聊不输出 homeEvents，不占 token。
 */
import type { CharacterProfile } from '../types';
import { DB } from './db';
import { recordHomeLifeEvent, type HomeLifeEventInput } from './homeOps';
import { announceChatGen, CHAT_GEN_EVENTS } from './chatGenEvents';

export function isHomeLiveSyncEnabled(char: CharacterProfile): boolean {
    return char.homeLiveSync === true;
}

const EVENT_TYPES = new Set(['buy', 'restock', 'consume', 'discard']);

/** 情绪评估 prompt 的可选追加段。开关关 / 没有住所档案时返回 ''，prompt 保持原样。 */
export async function buildHomeLifeSection(char: CharacterProfile): Promise<string> {
    if (!isHomeLiveSyncEnabled(char)) return '';
    try {
        const home = await DB.getHomeProfile(char.id);
        if (!home) return '';
        const items = home.rooms.flatMap(room => room.items.map(item => item.name));
        const supplies = home.supplies.map(supply => supply.name);
        const known = [...new Set([...items, ...supplies])].slice(0, 24).join('、') || '（暂无）';
        return `

## Optional side task: home inventory changes (minimal)
"${char.name}"'s home currently has: ${known}.
Only if this turn **explicitly** involves buying / restocking / using up / discarding a home item or supply, add a "homeEvents" array to the JSON above:
"homeEvents": [{"type":"buy|restock|consume|discard","name":"item name","roomName":"room name (buy only, optional)","kind":"durable|consumable (buy only, optional)"}]
List only what actually happened (1-3 entries). **Omit homeEvents entirely if nothing changed** (most chats don't). Write all name/roomName values in Simplified Chinese.`;
    } catch {
        return '';
    }
}

/** 情绪评估落地时顺手把 homeEvents 落进栖居档案；同一事件按天+类型+名称幂等去重。 */
export async function applyMergedHomeEvents(proposal: unknown, char: CharacterProfile): Promise<void> {
    if (!isHomeLiveSyncEnabled(char) || !Array.isArray(proposal)) return;
    const now = Date.now();
    const day = new Date(now).toISOString().slice(0, 10);
    const summaries: string[] = [];
    for (const raw of proposal.slice(0, 5)) {
        if (!raw || typeof raw !== 'object') continue;
        const row = raw as Record<string, unknown>;
        const type = row.type;
        const name = typeof row.name === 'string' ? row.name.trim().replace(/\s+/g, ' ').slice(0, 40) : '';
        if (!name || typeof type !== 'string' || !EVENT_TYPES.has(type)) continue;
        const input: HomeLifeEventInput = type === 'buy'
            ? { type: 'buy', name, roomName: typeof row.roomName === 'string' ? row.roomName : undefined,
                kind: row.kind === 'consumable' ? 'consumable' : 'durable' }
            : type === 'restock'
            ? { type: 'restock', name, roomName: typeof row.roomName === 'string' ? row.roomName : undefined }
            : { type: type as 'consume' | 'discard', name };
        const eventId = `home-eval:${day}:${type}:${name.toLocaleLowerCase().replace(/\s/g, '')}`;
        try {
            const result = await recordHomeLifeEvent(char.id, input, { source: 'chat', eventId, now });
            if (result?.changed && result.summary) summaries.push(result.summary);
        } catch {
            // 单条事件失败不影响情绪评估主链路
        }
    }
    // 个人二改：只有真正产生变动才弹一次轻量 toast，去重后无变化则静默。
    if (summaries.length) {
        announceChatGen(CHAT_GEN_EVENTS.homeUpdated, {
            charId: char.id, charName: char.name,
            summary: summaries.slice(0, 3).join('；') + (summaries.length > 3 ? ` 等 ${summaries.length} 项` : ''),
        });
    }
}
