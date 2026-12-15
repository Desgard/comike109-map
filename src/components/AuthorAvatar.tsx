import { Image } from 'expo-image';
import type { Author } from '../lib/authors';
import { View } from 'react-native';
import { AUTHORS } from '../lib/authors';
import { theme } from '../theme';
import { PixelBox, Txt } from './pixel';

// null = 还没有头像,显示首字母占位。补图时把图放进 assets/authors/ 并改成 require(...),随热更新下发。
const AVATARS: Record<Author['id'], number | null> = {
  taki: require('../../assets/authors/taki-pixel.png'),
  donggua: require('../../assets/authors/donggua-pixel.png'),
  clantri: require('../../assets/authors/clantri-pixel.png'),
};

/** 带像素框的方形头像。图片由 scripts/pixelate-avatars.py 从原图生成。 */
export function AuthorAvatar({ id, size }: { id: Author['id']; size: number }) {
  const source = AVATARS[id];
  return (
    <PixelBox unit={2}>
      {source != null ? (
        <Image source={source} style={{ width: size, height: size }} contentFit="cover" />
      ) : (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.pink }}>
          <Txt allowFontScaling={false} style={{ fontSize: size / 2 }}>{AUTHORS.find((a) => a.id === id)?.name.charAt(0)}</Txt>
        </View>
      )}
    </PixelBox>
  );
}
