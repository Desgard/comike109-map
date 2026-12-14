import { Image } from 'expo-image';
import type { Author } from '../lib/authors';
import { PixelBox } from './pixel';

const AVATARS: Record<Author['id'], number> = {
  taki: require('../../assets/authors/taki-pixel.png'),
  donggua: require('../../assets/authors/donggua-pixel.png'),
};

/** 带像素框的方形头像。图片由 scripts/pixelate-avatars.py 从原图生成。 */
export function AuthorAvatar({ id, size }: { id: Author['id']; size: number }) {
  return (
    <PixelBox unit={2}>
      <Image source={AVATARS[id]} style={{ width: size, height: size }} contentFit="cover" />
    </PixelBox>
  );
}
