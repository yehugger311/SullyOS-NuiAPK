/**
 * Personal fork patch for Xinchao-triggered amsg2 messages.
 *
 * Xinchao schedules messages directly on the Worker, so the APK never gets its
 * normal "build fire_pack -> putClientState -> schedule-message" path. When the
 * built-in amsg2 task list is empty, upstream markAmsgStateDirty() ignores chat
 * updates and the Worker keeps using an old fire_pack.
 *
 * This flag is enabled once at app startup in the personal APK. It makes every
 * chat turn refresh the role's cloud fire_pack as long as amsg2 is enabled for
 * that role, so a later Xinchao-triggered task always sees fresh context.
 *
 * Default is false so upstream tests and unpatched builds keep the original
 * zero-cost behavior.
 */
const XINCHAO_FORCE_FIRE_PACK_SYNC_KEY = 'amsg2_xinchao_force_fire_pack_sync';

export const enableXinchaoFirePackSync = (): void => {
  try {
    localStorage.setItem(XINCHAO_FORCE_FIRE_PACK_SYNC_KEY, '1');
  } catch { /* storage unavailable: fall back to original behavior */ }
};

export const isXinchaoFirePackSyncEnabled = (): boolean => {
  try {
    return localStorage.getItem(XINCHAO_FORCE_FIRE_PACK_SYNC_KEY) === '1';
  } catch {
    return false;
  }
};
