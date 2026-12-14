// 名单里的头像:整张图完整显示;没有图或没缓存时用名字首字。
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { size, theme } from '../theme';
import { Txt } from './pixel';

export function Portrait({ url, name }: { url?: string; name: string }) {
  const [failed, setFailed] = useState('');
  return (
    <View style={styles.frame}>
      {url && failed !== url ? (
        <Image source={url} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="disk" recyclingKey={url} onError={() => setFailed(url)} />
      ) : (
        <Txt style={{ color: theme.sub, fontSize: size.title }}>{[...name][0]}</Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: 66, height: 84, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: theme.sunken, borderWidth: 2, borderColor: theme.ink },
});
