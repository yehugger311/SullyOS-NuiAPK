import type { CharacterProfile, StoryTheaterEntry } from '../types';
import { resolveCharTimeZone, wallClockToTimestamp } from './timezone';

/** 剧情分支的「真实时间 / 手动跳时」模式。默认真实时间；只有显式 false 才是手动跳时。 */
export const isStoryRealTime = (entry: Pick<StoryTheaterEntry, 'storyRealTimeEnabled'> | null | undefined): boolean => (
    entry?.storyRealTimeEnabled !== false
);

/** datetime-local 控件的值（YYYY-MM-DDTHH:mm），无时区语义，按指定时区解释。 */
export interface StoryTimeJump {
    /** datetime-local 值，按用户本地墙钟填写。 */
    localWallClock: string;
    /** 用户所选时刻的时间戳（真实瞬时点）。 */
    timestamp: number;
}

export const storyTimeJumpTimestamp = (localWallClock: string): number => (
    wallClockToTimestamp(localWallClock)
);

/**
 * 把用户选定的时间写成一句明确的「用户本轮时间推进」。
 * 剧情预设原生就规定「优先执行用户本轮明确写出的时间推进 / 新日期锚点」，
 * 所以不需要新增专用协议，模型会照这句把 <scene_header><time> 改成该时刻。
 */
export const buildStoryTimeJumpText = (
    jump: StoryTimeJump,
    userTz?: string,
    char?: Pick<CharacterProfile, 'name'> & Partial<CharacterProfile>,
): string => {
    const localLabel = formatStoryClock(jump.timestamp, userTz);
    const charTz = char ? resolveCharTimeZone(char as CharacterProfile) : undefined;
    const charLabel = charTz ? formatStoryClock(jump.timestamp, charTz) : '';
    const parts = [`【时间跳转】把本剧场的当前时间设为 ${localLabel}（用户本地${userTz ? ` ${userTz}` : ''}）`];
    if (charLabel && charTz) parts.push(`角色当地（${charTz}）为 ${charLabel}`);
    parts.push('请把这一时刻写进本轮 <scene_header><time>，后续剧情以此为新锚点继续推进。');
    return parts.join('。') + '。';
};

/** 双时区各写各的：同一时刻分别按用户本地与角色时区显示。 */
export const formatStoryClock = (timestamp: number, timeZone?: string): string => {
    try {
        return new Intl.DateTimeFormat('zh-CN', {
            timeZone: timeZone || undefined,
            year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', hour12: false,
        }).format(new Date(timestamp)).replace(/\//g, '-');
    } catch {
        return new Date(timestamp).toLocaleString('zh-CN', { hour12: false });
    }
};

export const formatStoryDualClock = (
    timestamp: number,
    userTz: string | undefined,
    char: CharacterProfile | undefined,
): { user: string; char: string; charTz?: string } => {
    const charTz = char ? resolveCharTimeZone(char) : undefined;
    return {
        user: formatStoryClock(timestamp, userTz),
        char: charTz ? formatStoryClock(timestamp, charTz) : '',
        charTz,
    };
};

/** datetime-local 控件用：把时间戳按给定时区格式化为 YYYY-MM-DDTHH:mm。 */
export const toDatetimeLocalValue = (timestamp: number, timeZone?: string): string => {
    try {
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: timeZone || undefined,
            year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', hour12: false,
        }).formatToParts(new Date(timestamp));
        const get = (type: string) => parts.find(part => part.type === type)?.value || '';
        return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
    } catch {
        const d = new Date(timestamp);
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
};
