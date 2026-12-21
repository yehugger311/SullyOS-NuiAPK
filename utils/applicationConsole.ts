const TFLITE_XNNPACK_INFO = /^INFO:\s*Created TensorFlow Lite XNNPACK delegate for CPU\.?\s*$/i;

/**
 * Personal fork: Capacitor 插件"not implemented on android"是本机 WebView 的启动时序噪音——
 * 插件类已编进 dex、注册清单/Gradle 依赖齐全，只是 JS bridge 有时比原生插件先就绪。
 * 调用点全都 catch 了、业务无影响（StatusBar/通知/App 监听都正常，返回键还有原生 DOM 兜底），
 * 但 native bridge 会把 reject 冒泡到 console.error / unhandledrejection，被日志系统当成
 * 「应用报错」每次启动都弹，误导用户。这里统一判为无害，开发者日志仍保留。
 */
export const CAPACITOR_PLUGIN_UNIMPLEMENTED = /plugin is not implemented on (?:android|ios)/i;

/** Native/WASM runtimes sometimes send informational stderr through console.error. */
export const isBenignApplicationConsoleMessage = (message: string): boolean => {
  const text = String(message || '').trim();
  return TFLITE_XNNPACK_INFO.test(text) || CAPACITOR_PLUGIN_UNIMPLEMENTED.test(text);
};
