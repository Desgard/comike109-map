import { Image } from 'expo-image';
import type { Author } from '../lib/authors';
import { PixelBox } from './pixel';

const AVATARS: Record<Author['id'], number> = {
  taki: require('../../assets/authors/taki.jpg'),
  donggua: require('../../assets/authors/donggua.jpg'),
};

/** 带像素框的方形头像。冬瓜的原图是正方形,不会裁掉右下角的署名。 */
export function AuthorAvatar({ id, size }: { id: Author['id']; size: number }) {
  return (
    <PixelBox unit={2}>
      <Image source={AVATARS[id]} style={{ width: size, height: size }} contentFit="cover" />
    </PixelBox>
  );
}
