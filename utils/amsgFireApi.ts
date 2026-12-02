/**
 * Personal fork patch — 主动消息 2.0 定时消息重新支持「单独 API」。
 *
 * 上游 v3.13 起，定时主动消息的 API 固定跟随角色对话 API（dialogueApi）> 全局，
 * 旧的 proactiveConfig.secondaryApi（「API 配置」面板里的「主动消息用副 API」）
 * 不再参与取值。本 fork 把它接回来：开关打开且副 API 三件套齐全时优先用副 API，
 * 否则原样回落上游口径。定时消息、凭据行、调用记账三处共用这一个函数，口径一致。
 */
import type { APIConfig, CharacterProfile } from '../types';
import { llmApiType } from './llmEndpoint';
import { resolveDialogueApi } from './characterApi';

type AmsgFireApiChar = Pick<CharacterProfile, 'dialogueApi' | 'proactiveConfig'>;

/** 副 API 是否开且配齐（baseUrl / apiKey / model 缺一不可，跟 toCredentialValue 同口径）。 */
export const hasUsableAmsgSecondaryApi = (
  char: AmsgFireApiChar | null | undefined,
): boolean => {
  const pc = char?.proactiveConfig;
  return Boolean(pc?.useSecondaryApi && pc.secondaryApi?.baseUrl
    && pc.secondaryApi.apiKey && pc.secondaryApi.model);
};

/**
 * 定时主动消息最终用哪份 API：
 *   副 API（开了且配齐）> 角色对话 API > 全局。
 * 副 API 走 llmApiType 推断类型（它只有 baseUrl/apiKey/model，没有 apiType），
 * 规范化后与 resolveDialogueApi 的返回同形状，调用方无需改动。
 */
export const resolveAmsgFireApi = (
  globalApi: APIConfig,
  char: AmsgFireApiChar | null | undefined,
): APIConfig => {
  const secondary = char?.proactiveConfig?.useSecondaryApi ? char.proactiveConfig.secondaryApi : undefined;
  if (secondary?.baseUrl && secondary.apiKey && secondary.model) {
    const ownType = llmApiType(secondary);
    return {
      ...globalApi,
      baseUrl: secondary.baseUrl,
      apiKey: secondary.apiKey,
      model: secondary.model,
      apiType: ownType,
    };
  }
  return resolveDialogueApi(globalApi, char);
};
