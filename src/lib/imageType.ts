/** 按文件头认图片格式,返回扩展名;不是认得的图片返回空串(相册按扩展名识别类型,下载到错误页也靠它挡掉)。 */
export function imageExtension(b: Uint8Array): string {
  const starts = (at: number, ...bytes: number[]) => bytes.every((v, i) => b[at + i] === v);
  if (starts(0, 0xff, 0xd8, 0xff)) return 'jpg';
  if (starts(0, 0x89, 0x50, 0x4e, 0x47)) return 'png';
  if (starts(0, 0x47, 0x49, 0x46, 0x38)) return 'gif';
  if (starts(0, 0x52, 0x49, 0x46, 0x46) && starts(8, 0x57, 0x45, 0x42, 0x50)) return 'webp';
  return '';
}
