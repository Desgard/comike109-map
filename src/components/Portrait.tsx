// 名单里的头像:整张图完整显示;候选图依次回退,都没有就只留空框(不放占位文字)。
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { theme } from '../theme';

export function Portrait({ urls }: { urls: string[] }) {
  const [failed, setFailed] = useState<string[]>([]);
  const url = urls.find((u) => !failed.includes(u));
  return (
    <View style={styles.frame}>
      {url ? (
        <Image source={url} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="disk" recyclingKey={url} onError={() => setFailed((f) => [...f, url])} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: 66, height: 84, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: theme.sunken, borderWidth: 2, borderColor: theme.ink },
});
