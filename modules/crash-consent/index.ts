// React Native Firebase 的 setCrashlyticsCollectionEnabled 只改下次启动的设置;
// 这里直接调 Crashlytics SDK,让开启/关闭对当前进程和下次启动都立即生效。
import { requireOptionalNativeModule } from 'expo';

const native = requireOptionalNativeModule<{ setEnabled(enabled: boolean): void }>('CrashConsent');

export const setCrashlyticsSdkEnabled = (enabled: boolean) => native?.setEnabled(enabled);
