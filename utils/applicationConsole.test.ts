import { describe, expect, it } from 'vitest';
import { isBenignApplicationConsoleMessage } from './applicationConsole';

describe('application console classification', () => {
  it('recognizes the TensorFlow Lite XNNPACK startup line as informational', () => {
    expect(isBenignApplicationConsoleMessage('INFO: Created TensorFlow Lite XNNPACK delegate for CPU.')).toBe(true);
    expect(isBenignApplicationConsoleMessage(' INFO:   Created TensorFlow Lite XNNPACK delegate for CPU ')).toBe(true);
  });

  it('does not hide real TensorFlow or application failures', () => {
    expect(isBenignApplicationConsoleMessage('ERROR: TensorFlow Lite failed to create delegate')).toBe(false);
    expect(isBenignApplicationConsoleMessage('ReferenceError: runMemoryPalacePostHook is not defined')).toBe(false);
  });

  // Personal fork: Capacitor 插件启动时序的 not implemented 是伪错误，不该每次开 App 都弹
  it('treats Capacitor plugin not-implemented as benign noise', () => {
    expect(isBenignApplicationConsoleMessage('"LocalNotifications" plugin is not implemented on android')).toBe(true);
    expect(isBenignApplicationConsoleMessage('[UnhandledRejection] "App" plugin is not implemented on android')).toBe(true);
    expect(isBenignApplicationConsoleMessage('Native status bar setup failed "StatusBar" plugin is not implemented on android')).toBe(true);
    expect(isBenignApplicationConsoleMessage('"Foo" plugin is not implemented on ios')).toBe(true);
  });

  it('does not hide unrelated plugin errors', () => {
    expect(isBenignApplicationConsoleMessage('"LocalNotifications" plugin threw a real permission error')).toBe(false);
    expect(isBenignApplicationConsoleMessage('plugin is not implemented on windows')).toBe(false);
  });
});
