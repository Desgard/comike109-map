// 把图片存进系统相册。expo-media-library 是 1.9.0 之后才加的原生模块:
// 先探测再加载,旧安装包上 canSaveToPhotos 为 false,查看器退回「打开原图保存」。
import { requireOptionalNativeModule } from 'expo';
import { File, Paths } from 'expo-file-system';
import { imageExtension } from './imageType';

export const canSaveToPhotos = !!requireOptionalNativeModule('ExpoMediaLibrary');

export type SaveResult = 'saved' | 'denied' | 'download' | 'failed';

export async function saveToPhotos(url: string): Promise<SaveResult> {
  if (!canSaveToPhotos) return 'failed';
  const media: typeof import('expo-media-library/legacy') = require('expo-media-library/legacy');
  try {
    // 只要「添加照片」权限,不读相册
    if (!(await media.requestPermissionsAsync(true)).granted) return 'denied';
  } catch {
    return 'failed';
  }
  const stem = `save-${Date.now()}`;
  let file = new File(Paths.cache, stem);
  try {
    try {
      await File.downloadFileAsync(url, file, { idempotent: true });
      const ext = imageExtension(await file.bytes());
      if (!ext) return 'download';
      const named = new File(Paths.cache, `${stem}.${ext}`);
      await file.move(named);
      file = named;
    } catch {
      return 'download';
    }
    await media.saveToLibraryAsync(file.uri);
    return 'saved';
  } catch {
    return 'failed';
  } finally {
    try {
      if (file.exists) file.delete();
    } catch {}
  }
}
